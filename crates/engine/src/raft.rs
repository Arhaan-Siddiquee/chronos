use crate::config::*;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq, Eq)]
pub struct Entry {
    pub term: u64,
    pub cmd: Action,
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq, Eq)]
pub struct State {
    pub kv: Kv,
    pub seen: BTreeMap<String, i64>,
}
impl State {
    pub fn execute(&mut self, a: &Action, bug: &str) -> (i64, bool) {
        let dup = self.seen.contains_key(&a.id);
        if dup && bug != "retry" {
            return (self.seen[&a.id], false);
        }
        let prev = *self.kv.get(&a.key).unwrap_or(&0);
        let value = match a.op.as_str() {
            "put" => a.value,
            "add" => prev + a.value,
            "cas" if prev == a.expect || bug == "blindCas" => a.value,
            _ => prev,
        };
        if a.op != "get" {
            self.kv.insert(a.key.clone(), value);
        }
        self.seen.insert(a.id.clone(), value);
        (value, dup)
    }
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq, Eq)]
pub struct Snapshot {
    pub index: usize,
    pub term: u64,
    pub state: State,
}
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq, Eq)]
pub struct Disk {
    pub term: u64,
    pub voted: Option<usize>,
    pub base: Snapshot,
    pub log: Vec<Entry>,
    pub commit: usize,
}
impl Disk {
    pub fn last(&self) -> usize {
        self.base.index + self.log.len()
    }
    fn term_at(&self, i: usize) -> Option<u64> {
        if self.base.index == i {
            Some(self.base.term)
        } else {
            self.log
                .get(i.checked_sub(self.base.index + 1)?)
                .map(|e| e.term)
        }
    }
    pub fn entry(&self, i: usize) -> Option<&Entry> {
        self.log.get(i.checked_sub(self.base.index + 1)?)
    }
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum Msg {
    Timeout(u64),
    Beat(u64),
    RequestVote(u64, usize, u64),
    Vote(u64, bool),
    Append(u64, usize, u64, Vec<Entry>, usize),
    Ack(u64, usize, bool),
    Install(u64, Snapshot),
    Client(Action),
    Fault(Action),
    Recovery,
}
impl Msg {
    pub fn term(&self) -> u64 {
        match self {
            Self::RequestVote(t, ..)
            | Self::Vote(t, ..)
            | Self::Append(t, ..)
            | Self::Ack(t, ..)
            | Self::Install(t, ..) => *t,
            _ => 0,
        }
    }
    pub fn label(&self) -> String {
        match self {
            Self::Timeout(_) => "Election timeout".into(),
            Self::Beat(_) => "Heartbeat".into(),
            Self::RequestVote(..) => "RequestVote".into(),
            Self::Vote(_, ok) => if *ok { "Vote granted" } else { "Vote denied" }.into(),
            Self::Append(_, _, _, e, _) => {
                if e.is_empty() {
                    "Heartbeat".into()
                } else {
                    format!("AppendEntries ×{}", e.len())
                }
            }
            Self::Ack(_, i, ok) => format!("{} #{}", if *ok { "ACK" } else { "Reject" }, i),
            Self::Install(..) => "InstallSnapshot".into(),
            Self::Client(a) => format!("{} {} {}", a.id, a.op, a.key),
            Self::Fault(a) => a.op.clone(),
            Self::Recovery => "Recover".into(),
        }
    }
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum Effect {
    Send(usize, Msg),
    Timer(u64, Msg),
    Applied(usize, Entry, i64, bool),
    Reply(Action, i64),
    Note(String),
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Node {
    pub id: usize,
    pub role: String,
    pub disk: Disk,
    pub state: State,
    pub up: bool,
    pub paused: bool,
    pub drive: String,
    pub drift: u64,
    pub delay: u64,
    pub deadline: u64,
    votes: BTreeSet<usize>,
    matched: Vec<usize>,
    next: Vec<usize>,
    pub leader: Option<usize>,
}
impl Node {
    pub fn new(id: usize, c: &Config) -> Self {
        let state = State {
            kv: c.initial.clone(),
            ..Default::default()
        };
        let disk = Disk {
            base: Snapshot {
                state: state.clone(),
                ..Default::default()
            },
            ..Default::default()
        };
        Self {
            id,
            role: "follower".into(),
            disk,
            state,
            up: true,
            paused: false,
            drive: String::new(),
            drift: 100,
            delay: 0,
            deadline: 0,
            votes: BTreeSet::new(),
            matched: vec![0; c.nodes + 1],
            next: vec![1; c.nodes + 1],
            leader: None,
        }
    }
    fn reset(&mut self, at: u64, timeout: u64, out: &mut Vec<Effect>) {
        self.deadline = at + (timeout * 100 / self.drift.max(1)).max(1);
        out.push(Effect::Timer(self.deadline, Msg::Timeout(self.deadline)));
    }
    fn follow(&mut self, t: u64) {
        if t > self.disk.term {
            self.disk.term = t;
            self.disk.voted = None;
        }
        self.role = "follower".into();
        self.leader = None;
        self.votes.clear()
    }
    fn replicate(&self, p: usize) -> Effect {
        let d = &self.disk;
        let next = self.next[p].min(d.last() + 1);
        if next <= d.base.index {
            return Effect::Send(p, Msg::Install(d.term, d.base.clone()));
        }
        let prev = next - 1;
        let entries = d.log[prev - d.base.index..]
            .iter()
            .take(16)
            .cloned()
            .collect();
        Effect::Send(
            p,
            Msg::Append(d.term, prev, d.term_at(prev).unwrap(), entries, d.commit),
        )
    }
    fn broadcast(&self, c: &Config, out: &mut Vec<Effect>) {
        for p in 1..=c.nodes {
            if p != self.id {
                out.push(self.replicate(p));
            }
        }
    }
    fn apply(&mut self, to: usize, c: &Config, out: &mut Vec<Effect>) {
        let d = &mut self.disk;
        while d.commit < to && d.commit < d.last() {
            d.commit += 1;
            let e = d.entry(d.commit).unwrap().clone();
            let (value, dup) = if e.cmd.op.is_empty() {
                (0, false)
            } else {
                self.state.execute(&e.cmd, &c.bug)
            };
            out.push(Effect::Applied(d.commit, e.clone(), value, dup));
            if self.role == "leader" && !e.cmd.op.is_empty() {
                out.push(Effect::Reply(e.cmd, value))
            }
            if d.commit - d.base.index >= c.snapshot {
                d.base = Snapshot {
                    index: d.commit,
                    term: e.term,
                    state: self.state.clone(),
                };
                d.log.drain(..c.snapshot);
            }
        }
    }
    fn restart(&mut self, c: &Config, at: u64, timeout: u64, out: &mut Vec<Effect>) {
        self.up = true;
        self.paused = false;
        self.drive.clear();
        self.delay = 0;
        self.drift = 100;
        self.follow(self.disk.term);
        self.state = self.disk.base.state.clone();
        for e in self
            .disk
            .log
            .iter()
            .take(self.disk.commit - self.disk.base.index)
        {
            if !e.cmd.op.is_empty() {
                self.state.execute(&e.cmd, &c.bug);
            }
        }
        self.reset(at, timeout, out)
    }
    pub fn handle(
        &mut self,
        c: &Config,
        at: u64,
        timeout: u64,
        from: usize,
        m: Msg,
    ) -> Vec<Effect> {
        use Effect::*;
        use Msg::*;
        let mut out = vec![];
        if let Fault(a) = m {
            match a.op.as_str() {
                "crash" => {
                    self.up = false;
                    self.follow(self.disk.term);
                    self.state = State::default()
                }
                "restart" => self.restart(c, at, timeout, &mut out),
                "pause" | "exhaust" => {
                    self.paused = true;
                    out.push(Timer(at + a.value.max(1) as u64, Recovery))
                }
                "diskDelay" => self.delay = a.value as u64,
                "diskFail" | "diskFull" | "tornWrite" | "reorderWrite" => {
                    self.drive = a.op;
                    self.paused = true;
                    out.push(Note("Storage barrier failed. Replica fenced".into()))
                }
                "clock" => {
                    self.drift = a.value.max(1) as u64;
                    self.reset(at, timeout, &mut out)
                }
                "loseTail" => {
                    self.disk
                        .log
                        .truncate(self.disk.commit - self.disk.base.index);
                    self.restart(c, at, timeout, &mut out)
                }
                "bitFlip" => {
                    *self.state.kv.entry("balance".into()).or_default() ^= 1;
                    if c.bug != "replica" {
                        self.restart(c, at, timeout, &mut out);
                        out.push(Note("Restored from durable state".into()))
                    }
                }
                "walCorrupt" | "snapshotCorrupt" => {
                    let snap = a.op == "snapshotCorrupt";
                    if (snap && self.disk.base.index > 0)
                        || (!snap && self.disk.commit > self.disk.base.index)
                    {
                        if (snap && c.bug == "uncheckedSnapshot")
                            || (!snap && c.bug == "uncheckedWal")
                        {
                            if snap {
                                *self.disk.base.state.kv.entry("balance".into()).or_default() ^= 1
                            } else if let Some(e) = self
                                .disk
                                .log
                                .iter_mut()
                                .take(self.disk.commit - self.disk.base.index)
                                .rev()
                                .find(|e| !e.cmd.op.is_empty() && e.cmd.op != "get")
                            {
                                e.cmd.value ^= 1
                            }
                            self.restart(c, at, timeout, &mut out);
                        } else {
                            self.paused = true;
                            self.drive = "quarantined".into();
                            out.push(Note("Integrity guard rejected damaged media".into()))
                        }
                    }
                }
                _ => {}
            }
            return out;
        }
        if matches!(m, Recovery) && self.up && self.drive.is_empty() {
            self.paused = false;
            self.reset(at, timeout, &mut out);
            return out;
        }
        if !self.up || self.paused {
            return vec![Note("Unavailable".into())];
        }
        if m.term() > self.disk.term {
            self.follow(m.term());
            self.reset(at, timeout, &mut out)
        }
        let t = self.disk.term;
        let quorum = c.nodes / 2 + 1;
        match m {
            Timeout(deadline) if self.deadline == deadline && self.role != "leader" => {
                self.disk.term += 1;
                self.disk.voted = Some(self.id);
                self.leader = None;
                self.role = "candidate".into();
                self.votes = BTreeSet::from([self.id]);
                self.reset(at, timeout, &mut out);
                let d = &self.disk;
                for p in 1..=c.nodes {
                    if p != self.id {
                        out.push(Send(
                            p,
                            RequestVote(d.term, d.last(), d.term_at(d.last()).unwrap()),
                        ))
                    }
                }
            }
            RequestVote(term, last, lt) => {
                let ok = term == t
                    && (self.disk.voted.is_none()
                        || self.disk.voted == Some(from)
                        || c.bug == "doubleVote")
                    && (lt, last)
                        >= (
                            self.disk.term_at(self.disk.last()).unwrap(),
                            self.disk.last(),
                        );
                if ok {
                    self.disk.voted = Some(from);
                    self.reset(at, timeout, &mut out)
                }
                out.push(Send(from, Vote(t, ok)))
            }
            Vote(term, true) if term == t && self.role == "candidate" => {
                self.votes.insert(from);
                if self.votes.len() >= quorum {
                    self.role = "leader".into();
                    self.leader = Some(self.id);
                    self.next.fill(self.disk.last() + 1);
                    self.matched.fill(0);
                    self.disk.log.push(Entry {
                        term: t,
                        ..Default::default()
                    });
                    self.broadcast(c, &mut out);
                    out.push(Timer(at + c.heartbeat, Beat(t)));
                    out.push(Note(format!("Leader elected · term {t}")))
                }
            }
            Beat(term) if term == t && self.role == "leader" => {
                self.broadcast(c, &mut out);
                out.push(Timer(at + c.heartbeat, Beat(t)))
            }
            Append(term, prev, pt, entries, commit) => {
                if term == t {
                    self.follow(t);
                    self.leader = Some(from);
                    self.reset(at, timeout, &mut out)
                }
                if term != t || self.disk.term_at(prev) != Some(pt) {
                    out.push(Send(from, Ack(t, prev, false)));
                    return out;
                }
                let matched = prev + entries.len();
                for (k, e) in entries.into_iter().enumerate() {
                    let i = prev + 1 + k;
                    if self.disk.term_at(i) != Some(e.term) {
                        if i <= self.disk.commit {
                            out.push(Note("Rejected overwrite of committed prefix".into()));
                            out.push(Send(from, Ack(t, prev, false)));
                            return out;
                        }
                        self.disk.log.truncate(i - self.disk.base.index - 1);
                        self.disk.log.push(e);
                    }
                }
                self.apply(commit.min(matched), c, &mut out);
                out.push(Send(from, Ack(t, matched, true)))
            }
            Install(term, s) if term == t => {
                self.follow(t);
                self.leader = Some(from);
                self.reset(at, timeout, &mut out);
                let i = s.index;
                if i > self.disk.commit {
                    if self.disk.term_at(i) == Some(s.term) {
                        self.disk.log.drain(..i - self.disk.base.index);
                    } else {
                        self.disk.log.clear()
                    }
                    self.state = s.state.clone();
                    self.disk.base = s;
                    self.disk.commit = i;
                }
                out.push(Send(from, Ack(t, i, true)))
            }
            Ack(term, i, ok) if term == t && self.role == "leader" => {
                if ok {
                    self.matched[from] = i.max(self.matched[from]);
                    self.next[from] = self.matched[from] + 1;
                    self.matched[self.id] = self.disk.last();
                    let mut matches = self.matched[1..].to_vec();
                    matches.sort_unstable();
                    let high = matches[c.nodes - quorum];
                    if high > self.disk.commit && self.disk.term_at(high) == Some(t) {
                        self.apply(high, c, &mut out);
                        self.broadcast(c, &mut out)
                    } else if self.next[from] <= self.disk.last() {
                        out.push(self.replicate(from))
                    }
                } else if i + 1 == self.next[from] && self.next[from] > 1 {
                    self.next[from] -= 1;
                    out.push(self.replicate(from))
                }
            }
            Client(a) => {
                if self.role != "leader" {
                    if c.bug == "stale" && a.op == "get" {
                        let v = *self.state.kv.get(&a.key).unwrap_or(&0);
                        out.push(Reply(a, v))
                    } else {
                        out.push(Note("No leader at target · retry required".into()))
                    }
                } else {
                    if c.bug == "unsafeAck" {
                        let mut spec = self.state.clone();
                        let v = spec.execute(&a, &c.bug).0;
                        out.push(Reply(a.clone(), v))
                    }
                    self.disk.log.push(Entry { term: t, cmd: a });
                    self.broadcast(c, &mut out)
                }
            }
            _ => {}
        }
        out
    }
}
