pub mod config;
pub mod net;
pub mod raft;
pub mod sdk;
pub mod verify;
use config::*;
use net::*;
use raft::*;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{cmp::Reverse, collections::BTreeMap};
use verify::*;
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct View {
    id: usize,
    role: String,
    term: u64,
    commit: usize,
    last: usize,
    base: usize,
    up: bool,
    paused: bool,
    drive: String,
    kv: Kv,
    isolated: bool,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Event {
    pub at: u64,
    pub kind: String,
    pub label: String,
    pub from: usize,
    pub to: usize,
    pub parent: usize,
    pub prior: usize,
    pub clock: u64,
    pub state: Option<View>,
    pub tx: Vec<String>,
    pub sent: Vec<usize>,
    pub dropped: Vec<usize>,
    pub message: Value,
}
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct Metrics {
    pub messages: usize,
    pub dropped: usize,
    pub writes: usize,
    pub replies: usize,
    pub elections: Vec<u64>,
    pub recovery: Vec<u64>,
    pub snapshots: usize,
    pub time: u64,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Report {
    pub engine: String,
    pub seed: u32,
    pub events: Vec<Event>,
    pub clients: BTreeMap<String, ClientOp>,
    pub issues: Vec<Issue>,
    pub metrics: Metrics,
    pub linear: String,
    pub convergence: String,
    pub complete: bool,
    pub reason: String,
}
#[derive(Clone, Serialize, Deserialize)]
struct Task {
    at: u64,
    seq: u64,
    from: usize,
    to: usize,
    msg: Msg,
    parent: usize,
    clock: u64,
}
impl PartialEq for Task {
    fn eq(&self, o: &Self) -> bool {
        (self.at, self.seq) == (o.at, o.seq)
    }
}
impl Eq for Task {}
impl Ord for Task {
    fn cmp(&self, o: &Self) -> std::cmp::Ordering {
        (self.at, self.seq).cmp(&(o.at, o.seq))
    }
}
impl PartialOrd for Task {
    fn partial_cmp(&self, o: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(o))
    }
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Simulation {
    pub c: Config,
    pub nodes: Vec<Node>,
    net: Network,
    rng: Rng,
    queue: std::collections::BinaryHeap<Reverse<Task>>,
    seq: u64,
    pub events: Vec<Event>,
    check: Checker,
    metrics: Metrics,
    prior: Vec<usize>,
    clock: Vec<u64>,
    last_crash: usize,
    last_change: u64,
    election_start: Vec<u64>,
    recovery_start: Option<u64>,
    last_view: Vec<Option<View>>,
    approx: usize,
}
pub trait Adapter {
    fn dispatch(
        &mut self,
        n: &mut Node,
        c: &Config,
        at: u64,
        timeout: u64,
        from: usize,
        m: Msg,
    ) -> Result<Vec<Effect>, String>;
}
pub struct Memory;
impl Adapter for Memory {
    fn dispatch(
        &mut self,
        n: &mut Node,
        c: &Config,
        at: u64,
        timeout: u64,
        from: usize,
        m: Msg,
    ) -> Result<Vec<Effect>, String> {
        Ok(n.handle(c, at, timeout, from, m))
    }
}
impl Simulation {
    pub fn new(c: Config) -> Result<Self, String> {
        c.validate()?;
        let size = c.nodes + 1;
        let mut s = Self {
            nodes: (0..size).map(|i| Node::new(i, &c)).collect(),
            net: Network::new(&c),
            rng: Rng(if c.seed == 0 { 0x9137024d } else { c.seed }),
            queue: Default::default(),
            seq: 0,
            events: vec![],
            check: Checker {
                model: c.initial.clone(),
                ..Default::default()
            },
            metrics: Default::default(),
            prior: vec![0; size],
            clock: vec![0; size],
            last_crash: 0,
            last_change: 0,
            election_start: vec![0; size],
            recovery_start: None,
            last_view: vec![None; size],
            approx: 0,
            c,
        };
        for i in 1..size {
            let t = s.timeout();
            s.nodes[i].deadline = t;
            s.push(t, 0, i, Msg::Timeout(t), 0)
        }
        for a in s.c.actions.clone() {
            let m = if OPS.contains(&a.op.as_str()) {
                Msg::Client(a.clone())
            } else {
                Msg::Fault(a.clone())
            };
            s.push(a.at, 0, a.node, m, 0)
        }
        Ok(s)
    }
    fn timeout(&mut self) -> u64 {
        self.c.election + self.rng.next(self.c.election)
    }
    fn push(&mut self, at: u64, from: usize, to: usize, msg: Msg, clock: u64) {
        if at > self.c.duration {
            return;
        }
        self.seq += 1;
        let seq = if self.c.order == "reverse" {
            u64::MAX - self.seq
        } else {
            self.seq
        };
        self.queue.push(Reverse(Task {
            at,
            seq,
            from,
            to,
            msg,
            parent: self.check.event,
            clock,
        }))
    }
    fn target(&self) -> usize {
        self.nodes[1..]
            .iter()
            .filter(|n| n.up && !n.paused && n.role == "leader")
            .max_by_key(|n| (n.disk.term, n.id))
            .map(|n| n.id)
            .unwrap_or(1)
    }
    pub fn step(&mut self, adapter: &mut dyn Adapter) -> Result<bool, String> {
        let task = loop {
            let Some(Reverse(t)) = self.queue.pop() else {
                return Ok(false);
            };
            if let Msg::Timeout(d) = t.msg {
                let n = &self.nodes[t.to];
                if n.deadline != d || n.role == "leader" || !n.up || n.paused {
                    continue;
                }
            }
            if let Msg::Beat(term) = t.msg {
                let n = &self.nodes[t.to];
                if n.disk.term != term || n.role != "leader" || !n.up || n.paused {
                    continue;
                }
            }
            break t;
        };
        let Task {
            at,
            from,
            mut to,
            msg,
            parent,
            clock,
            ..
        } = task;
        if to == 0 {
            to = if matches!(&msg,Msg::Fault(a) if a.op=="restart") && self.last_crash != 0 {
                self.last_crash
            } else {
                self.target()
            }
        }
        let num = self.events.len() + 1;
        self.check.event = num;
        self.check.at = at;
        self.metrics.time = at;
        let mut kind = if from > 0 { "packet" } else { "timer" };
        let mut label = msg.label();
        let mut tx = vec![];
        let mut network = false;
        let message = match &msg {
            Msg::Fault(a) => {
                kind = "fault";
                network = self.net.fault(&self.c, to, a);
                self.last_change = at;
                if a.op == "crash" {
                    self.last_crash = to;
                    self.recovery_start = Some(at)
                }
                if a.op == "isolate" {
                    self.recovery_start = Some(at)
                }
                if ["heal", "restart", "connect"].contains(&a.op.as_str()) {
                    kind = "recovery"
                }
                json!(a)
            }
            Msg::Client(a) => {
                kind = "client";
                self.last_change = at;
                tx.push(a.id.clone());
                self.check.clients.entry(a.id.clone()).or_insert(ClientOp {
                    cmd: a.clone(),
                    start: num,
                    end: None,
                    value: None,
                    latency: None,
                });
                json!(a)
            }
            Msg::Append(t, i, pt, entries, commit) => {
                tx = entries
                    .iter()
                    .filter_map(|e| (!e.cmd.id.is_empty()).then_some(e.cmd.id.clone()))
                    .collect();
                json!({"term":t,"prevIndex":i,"prevTerm":pt,"commit":commit,"transactions":tx})
            }
            Msg::Install(t, s) => json!({"term":t,"snapshot":s.index}),
            Msg::Timeout(_) => {
                kind = "election";
                self.election_start[to] = at;
                json!(msg)
            }
            _ => json!(msg),
        };
        self.clock[to] = self.clock[to].max(clock) + 1;
        let logical = self.clock[to];
        let timeout = self.timeout();
        let d = &self.nodes[to].disk;
        let before = (d.term, d.voted, d.last(), d.commit, d.base.index);
        let effects = if network {
            vec![]
        } else {
            adapter.dispatch(&mut self.nodes[to], &self.c, at, timeout, from, msg)?
        };
        let n = &self.nodes[to];
        let d = &n.disk;
        if before != (d.term, d.voted, d.last(), d.commit, d.base.index) {
            self.metrics.writes += 1
        }
        if before.4 != d.base.index {
            self.metrics.snapshots += 1
        }
        let mut sent = vec![];
        let mut dropped = vec![];
        for effect in effects {
            match effect {
                Effect::Timer(t, m) => self.push(t, 0, to, m, logical),
                Effect::Send(p, m) => {
                    let times =
                        self.net
                            .send(&self.c, &mut self.rng, at + self.nodes[to].delay, to, p);
                    self.metrics.messages += 1;
                    if times.is_empty() {
                        self.metrics.dropped += 1;
                        dropped.push(p)
                    } else {
                        sent.push(p)
                    }
                    for t in times {
                        self.push(t, to, p, m.clone(), logical)
                    }
                }
                Effect::Applied(i, e, v, dup) => {
                    self.check.applied(to, i, &e, v, dup);
                    kind = "commit";
                    label.push_str(&format!(" · commit #{i}"));
                    if !e.cmd.id.is_empty() {
                        tx.push(e.cmd.id.clone());
                        label.push_str(&format!(" {} = {v}", e.cmd.id))
                    }
                }
                Effect::Reply(a, val) => {
                    if let Some(x) = self.check.clients.get_mut(&a.id) {
                        if x.end.is_none() {
                            x.end = Some(num);
                            x.value = Some(val);
                            x.latency = Some(at - x.cmd.at);
                            self.metrics.replies += 1
                        } else if x.value != Some(val) {
                            let expected = format!("{:?}", x.value);
                            self.check.fail(
                                "Inconsistent retry",
                                vec![to],
                                &a.id,
                                expected,
                                val.to_string(),
                            )
                        }
                    }
                }
                Effect::Note(s) => {
                    if s.starts_with("Leader elected") {
                        kind = "leader";
                        self.metrics.elections.push(at - self.election_start[to]);
                        if let Some(t) = self.recovery_start.take() {
                            self.metrics.recovery.push(at - t)
                        }
                    }
                    label.push_str(" · ");
                    label.push_str(&s)
                }
            }
        }
        let n = &self.nodes[to];
        self.check.inspect(n);
        let v = View {
            id: to,
            role: n.role.clone(),
            term: n.disk.term,
            commit: n.disk.commit,
            last: n.disk.last(),
            base: n.disk.base.index,
            up: n.up,
            paused: n.paused,
            drive: n.drive.clone(),
            kv: n.state.kv.clone(),
            isolated: self.net.isolated.contains(&to),
        };
        let state = if self.last_view[to].as_ref() == Some(&v) {
            None
        } else {
            self.last_view[to] = Some(v.clone());
            Some(v)
        };
        self.approx +=
            440 + label.len() + state.as_ref().map_or(0, |v| v.kv.len() * 100) + tx.len() * 100;
        self.events.push(Event {
            at,
            from,
            to,
            parent,
            prior: self.prior[to],
            kind: kind.into(),
            label,
            clock: logical,
            state,
            tx,
            sent,
            dropped,
            message,
        });
        self.prior[to] = num;
        Ok(true)
    }
    pub fn run(
        mut self,
        adapter: &mut dyn Adapter,
        limit: usize,
        bytes: usize,
        mut cancel: impl FnMut() -> bool,
    ) -> Result<Report, String> {
        let mut reason = String::new();
        loop {
            if self.queue.is_empty() {
                break;
            }
            if self.events.len() >= limit {
                reason = "Event limit reached".into();
                break;
            }
            if self.approx + self.queue.len() * 3200 > bytes {
                reason = "Trace memory budget reached".into();
                break;
            }
            if self.events.len() % 64 == 0 && cancel() {
                reason = "Cancelled or time budget reached".into();
                break;
            }
            if !self.step(adapter)? {
                break;
            }
        }
        let complete = reason.is_empty();
        if complete {
            self.metrics.time = self.c.duration
        }
        let linear = self.check.finish(&self.c, complete);
        let convergence = if !complete
            || self.net.disrupted()
            || self.c.duration - self.last_change < self.c.convergence
            || self.nodes[1..].iter().any(|x| !x.up || x.paused)
        {
            "inconclusive"
        } else if self.nodes[1..]
            .iter()
            .all(|n| n.disk.commit == self.check.latest && n.state.kv == self.check.model)
            && self.nodes[1..]
                .iter()
                .filter(|n| n.role == "leader")
                .count()
                == 1
        {
            "passed"
        } else {
            "bound exceeded"
        };
        Ok(Report {
            engine: VERSION.into(),
            seed: self.c.seed,
            events: self.events,
            issues: self.check.issues,
            clients: self.check.clients,
            metrics: self.metrics,
            linear,
            convergence: convergence.into(),
            complete,
            reason,
        })
    }
}
pub fn simulate(c: Config, limit: usize) -> Result<Report, String> {
    Simulation::new(c)?.run(&mut Memory, limit, 96 * 1024 * 1024, || false)
}
pub fn minimize(mut c: Config, limit: usize) -> Result<Value, String> {
    let base = simulate(c.clone(), limit)?;
    let sig = &base
        .issues
        .first()
        .ok_or("No violation to minimize")?
        .signature;
    let mut count = 0;
    let mut parts = 2;
    while !c.actions.is_empty() && count < 96 {
        let n = c.actions.len();
        let size = n.div_ceil(parts);
        let mut changed = false;
        for k in (0..n).step_by(size) {
            if count >= 96 {
                break;
            }
            let mut trial = c.clone();
            trial.actions.drain(k..(k + size).min(n));
            count += 1;
            let r = simulate(trial.clone(), limit)?;
            if r.complete && r.issues.iter().any(|x| x.signature == *sig) {
                c = trial;
                changed = true;
                parts = parts.saturating_sub(1).max(2);
                break;
            }
        }
        if !changed {
            if parts >= n {
                break;
            }
            parts = (parts * 2).min(n)
        }
    }
    let r = simulate(c.clone(), limit)?;
    if !r.complete || !r.issues.iter().any(|x| x.signature == *sig) {
        return Err("Reduced case did not reproduce".into());
    }
    Ok(
        json!({"config":c,"signature":sig,"attempts":count,"original":base.events.len(),"reduced":r.events.len(),"verified":true}),
    )
}
pub fn request(data: &str, limit: usize) -> Result<String, String> {
    if data.len() > 1024 * 1024 {
        return Err("Input exceeds 1 MiB".into());
    }
    let x: Value = serde_json::from_str(data).map_err(|e| e.to_string())?;
    if x["mode"] == "examples" {
        return Ok(json!(examples()).to_string());
    }
    let c: Config = serde_json::from_value(x["config"].clone()).map_err(|e| e.to_string())?;
    if x["mode"] == "minimize" {
        return Ok(minimize(c, limit)?.to_string());
    }
    let r = simulate(c, limit)?;
    serde_json::to_string(&r).map_err(|e| e.to_string())
}
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {static BUF:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};}
    #[no_mangle]
    pub extern "C" fn reserve(len: usize) -> *mut u8 {
        BUF.with(|b| {
            let mut v = b.borrow_mut();
            v.resize(len, 0);
            v.as_mut_ptr()
        })
    }
    #[no_mangle]
    pub extern "C" fn execute() -> usize {
        BUF.with(|b| {
            let mut v = b.borrow_mut();
            let result = request(std::str::from_utf8(&v).unwrap_or(""), 50000)
                .unwrap_or_else(|error| json!({"error":error}).to_string());
            *v = result.into_bytes();
            v.len()
        })
    }
    #[no_mangle]
    pub extern "C" fn result() -> *const u8 {
        BUF.with(|b| b.borrow().as_ptr())
    }
}
