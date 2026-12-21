use crate::{config::*, raft::*};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Issue {
    pub event: usize,
    pub at: u64,
    pub kind: String,
    pub nodes: Vec<usize>,
    pub tx: String,
    pub expected: String,
    pub actual: String,
    pub signature: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ClientOp {
    pub cmd: Action,
    pub start: usize,
    pub end: Option<usize>,
    pub value: Option<i64>,
    pub latency: Option<u64>,
}
#[derive(Default, Clone, Debug, Serialize, Deserialize)]
pub struct Checker {
    pub committed: BTreeMap<usize, Entry>,
    pub model: Kv,
    pub seen: BTreeMap<String, i64>,
    pub leaders: BTreeMap<u64, usize>,
    pub issues: Vec<Issue>,
    pub clients: BTreeMap<String, ClientOp>,
    pub event: usize,
    pub at: u64,
    pub latest: usize,
    pub hashes: BTreeMap<usize, u64>,
}
fn fingerprint(kv: &Kv) -> u64 {
    kv.iter().fold(0xcbf29ce484222325, |h, (k, v)| {
        k.bytes()
            .chain(v.to_le_bytes())
            .fold(h, |h, b| (h ^ b as u64).wrapping_mul(1099511628211))
    })
}
fn model(kv: &mut Kv, a: &Action) -> i64 {
    let old = kv.get(&a.key).copied().unwrap_or_default();
    if a.op == "get" {
        return old;
    }
    let x = if a.op == "add" {
        old + a.value
    } else if a.op == "cas" && old != a.expect {
        old
    } else {
        a.value
    };
    kv.insert(a.key.clone(), x);
    x
}
impl Checker {
    pub fn fail(
        &mut self,
        kind: &str,
        nodes: Vec<usize>,
        tx: &str,
        expected: String,
        actual: String,
    ) {
        let signature = format!("{kind}/{nodes:?}/{tx}");
        if self.issues.len() < 128 && !self.issues.iter().any(|x| x.signature == signature) {
            self.issues.push(Issue {
                event: self.event,
                at: self.at,
                kind: kind.into(),
                nodes,
                tx: tx.into(),
                expected,
                actual,
                signature,
            })
        }
    }
    pub fn applied(&mut self, id: usize, i: usize, e: &Entry, value: i64, dup: bool) {
        let a = &e.cmd;
        if dup {
            self.fail(
                "Duplicate transaction",
                vec![id],
                &a.id,
                "Applied once".into(),
                format!("Repeated at index {i}"),
            )
        }
        if let Some(old) = self.committed.get(&i) {
            if old != e {
                self.fail(
                    "Committed log disagreement",
                    vec![id],
                    &a.id,
                    format!("{old:?}"),
                    format!("{e:?}"),
                )
            }
            return;
        }
        if i != self.latest + 1 {
            self.fail(
                "Invalid commit transition",
                vec![id],
                &a.id,
                (self.latest + 1).to_string(),
                i.to_string(),
            );
            return;
        }
        self.latest = i;
        self.committed.insert(i, e.clone());
        if !a.op.is_empty() {
            let expected = *self
                .seen
                .entry(a.id.clone())
                .or_insert_with(|| model(&mut self.model, a));
            if expected != value {
                self.fail(
                    "State machine safety",
                    vec![id],
                    &a.id,
                    expected.to_string(),
                    value.to_string(),
                )
            }
        }
        self.hashes.insert(i, fingerprint(&self.model));
    }
    pub fn inspect(&mut self, n: &Node) {
        if !n.up || n.paused {
            return;
        }
        if n.role == "leader" {
            let other = *self.leaders.entry(n.disk.term).or_insert(n.id);
            if other != n.id {
                self.fail(
                    "Election safety",
                    vec![other, n.id],
                    "",
                    format!("One leader in term {}", n.disk.term),
                    format!("N{other} and N{}", n.id),
                )
            }
        }
        let i = n.disk.commit;
        if let Some(hash) = self.hashes.get(&i) {
            if *hash != fingerprint(&n.state.kv) {
                let tx = self
                    .committed
                    .get(&i)
                    .map(|e| e.cmd.id.clone())
                    .unwrap_or_default();
                self.fail(
                    "Replica integrity",
                    vec![n.id],
                    &tx,
                    format!("Committed state #{i}, fingerprint {hash}"),
                    format!("{:?}", n.state.kv),
                )
            }
        }
    }
    pub fn finish(&mut self, c: &Config, complete: bool) -> String {
        if !complete {
            return "incomplete".into();
        }
        let mut pending = false;
        for op in self.clients.clone().values() {
            if op.end.is_none() {
                pending = true
            }
            if op.end.is_some() && op.cmd.op != "get" && !self.seen.contains_key(&op.cmd.id) {
                self.fail(
                    "Acknowledged without commit",
                    vec![],
                    &op.cmd.id,
                    "Durable quorum before reply".into(),
                    "No committed entry by end of run".into(),
                )
            }
        }
        let mut status = "passed";
        let keys: BTreeSet<_> = self.clients.values().map(|x| x.cmd.key.clone()).collect();
        for key in keys {
            let ops: Vec<_> = self.clients.values().filter(|x| x.cmd.key == key).collect();
            if ops.len() > 48 {
                status = "inconclusive";
                continue;
            }
            let mut budget = 50000;
            let mut visited = BTreeSet::new();
            let ok = search(
                &ops,
                &key,
                0,
                *c.initial.get(&key).unwrap_or(&0),
                &mut budget,
                &mut visited,
            );
            if !ok {
                if budget == 0 {
                    status = "inconclusive";
                    continue;
                }
                let ids = ops
                    .iter()
                    .map(|x| x.cmd.id.clone())
                    .collect::<Vec<_>>()
                    .join(",");
                self.fail(
                    "Linearizability",
                    vec![],
                    &ids,
                    format!("Legal sequential order on {key} respecting real time"),
                    format!("No order for {ids}"),
                );
                return "failed".into();
            }
        }
        if pending {
            "incomplete".into()
        } else {
            status.into()
        }
    }
}
fn search(
    ops: &[&ClientOp],
    key: &str,
    mask: u64,
    value: i64,
    budget: &mut u32,
    visited: &mut BTreeSet<(u64, i64)>,
) -> bool {
    if *budget == 0 || !visited.insert((mask, value)) {
        return false;
    }
    *budget -= 1;
    let left = || {
        ops.iter()
            .enumerate()
            .filter(|(i, _)| mask & (1u64 << i) == 0)
    };
    let Some(first) = left().filter_map(|(_, a)| a.end).min() else {
        return true;
    };
    for (i, a) in left() {
        if a.start > first {
            continue;
        }
        let mut kv = Kv::from([(key.to_string(), value)]);
        let result = model(&mut kv, &a.cmd);
        if a.value.is_none_or(|v| v == result)
            && search(ops, key, mask | (1u64 << i), kv[key], budget, visited)
        {
            return true;
        }
    }
    false
}
