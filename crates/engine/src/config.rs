use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const VERSION: &str = "0.1.0";
pub type Kv = BTreeMap<String, i64>;
pub const FAULTS: &[&str] = &[
    "crash",
    "restart",
    "isolate",
    "heal",
    "cut",
    "connect",
    "pause",
    "clock",
    "diskFail",
    "diskFull",
    "tornWrite",
    "diskDelay",
    "reorderWrite",
    "loseTail",
    "walCorrupt",
    "snapshotCorrupt",
    "bitFlip",
    "loss",
    "delay",
    "duplicate",
    "reorder",
    "bandwidth",
    "exhaust",
];
pub const OPS: &[&str] = &["put", "add", "get", "cas"];
pub const BUGS: &[&str] = &[
    "none",
    "retry",
    "stale",
    "doubleVote",
    "unsafeAck",
    "uncheckedWal",
    "uncheckedSnapshot",
    "replica",
    "blindCas",
];
#[derive(Default, Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default, deny_unknown_fields)]
pub struct Action {
    pub at: u64,
    pub op: String,
    pub node: usize,
    pub peer: usize,
    pub id: String,
    pub key: String,
    pub value: i64,
    pub expect: i64,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
pub struct Config {
    pub seed: u32,
    pub nodes: usize,
    pub latency: u64,
    pub jitter: u64,
    pub loss: u32,
    pub heartbeat: u64,
    pub election: u64,
    pub duration: u64,
    pub snapshot: usize,
    pub initial: Kv,
    pub bug: String,
    pub actions: Vec<Action>,
    pub convergence: u64,
    pub links: Vec<[usize; 2]>,
    pub order: String,
}
impl Default for Config {
    fn default() -> Self {
        Self {
            seed: 42,
            nodes: 5,
            latency: 8,
            jitter: 5,
            loss: 0,
            heartbeat: 65,
            election: 190,
            duration: 2600,
            snapshot: 8,
            initial: Kv::from([("balance".into(), 100)]),
            bug: "none".into(),
            actions: vec![],
            convergence: 450,
            links: vec![],
            order: "fifo".into(),
        }
    }
}
fn safe(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 40
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"_-.".contains(&b))
        && !["__proto__", "constructor", "prototype"].contains(&s)
}
impl Config {
    pub fn validate(&self) -> Result<(), String> {
        let c = self;
        if !(3..=63).contains(&c.nodes)
            || !(1..=500).contains(&c.latency)
            || c.jitter > 500
            || c.loss > 100
            || !(10..=5000).contains(&c.heartbeat)
            || c.election <= c.heartbeat
            || c.election > 20000
            || !(100..=3_600_000).contains(&c.duration)
            || !(1..=1024).contains(&c.snapshot)
            || c.convergence > 60000
            || !["fifo", "reverse"].contains(&c.order.as_str())
        {
            return Err("Check replicas (3–63), duration (100–3600000 ms), latency (1–500), jitter (0–500), loss (0–100), heartbeat (10–5000), election (> heartbeat, ≤20000) and snapshot interval (1–1024).".into());
        }
        if !BUGS.contains(&c.bug.as_str())
            || c.initial.len() > 128
            || c.initial
                .iter()
                .any(|(k, v)| !safe(k) || v.unsigned_abs() > 1_000_000_000)
            || c.actions.len() > 4096
            || c.links.len() > 4096
            || c.links
                .iter()
                .any(|[a, b]| *a == 0 || *b == 0 || *a > c.nodes || *b > c.nodes || a == b)
        {
            return Err(
                "Invalid bug, initial data, actions or directed link. Use 1-based endpoints."
                    .into(),
            );
        }
        let mut ids = BTreeMap::new();
        for (i, a) in c.actions.iter().enumerate() {
            let txn = OPS.contains(&a.op.as_str());
            if a.at > c.duration
                || a.node > c.nodes
                || a.peer > c.nodes
                || a.value.unsigned_abs() > 1_000_000_000
                || a.expect.unsigned_abs() > 1_000_000_000
                || (!txn && !FAULTS.contains(&a.op.as_str()))
                || a.id.len() > 40
                || a.key.len() > 40
                || (txn && (!safe(&a.id) || !safe(&a.key)))
                || (!txn && (!(0..=60000).contains(&a.value)))
                || (["loss", "reorder", "duplicate"].contains(&a.op.as_str()) && a.value > 100)
                || (["cut", "connect"].contains(&a.op.as_str())
                    && (a.node == 0 || a.peer == 0 || a.node == a.peer))
            {
                return Err(format!(
                    "Invalid action {}. Check time, operation, node, value, id and key.",
                    i + 1
                ));
            }
            if txn {
                let intent = (&a.key, &a.op, a.value, a.expect);
                if ids.insert(&a.id, intent).is_some_and(|old| old != intent) {
                    return Err(format!("Transaction {} changed on retry", a.id));
                }
            }
        }
        Ok(())
    }
}
fn tx(at: u64, op: &str, id: &str, value: i64) -> Action {
    Action {
        at,
        op: op.into(),
        id: id.into(),
        key: "balance".into(),
        value,
        ..Default::default()
    }
}
fn fault(at: u64, op: &str, node: usize, value: i64) -> Action {
    Action {
        at,
        op: op.into(),
        node,
        value,
        ..Default::default()
    }
}
pub fn examples() -> Vec<serde_json::Value> {
    let mut out = vec![];
    let mut add = |name: &str, bug: &str, extra: Vec<Action>| {
        let mut c = Config {
            bug: bug.into(),
            ..Default::default()
        };
        c.actions = vec![
            tx(430, "add", "T1", 25),
            tx(580, "add", "T2", -10),
            tx(860, "get", "T3", 0),
            tx(1190, "put", "T4", 82),
            tx(1500, "add", "T5", 5),
            tx(1840, "get", "T6", 0),
        ];
        c.actions.extend(extra);
        c.actions.sort_by_key(|a| a.at);
        if bug == "uncheckedSnapshot" {
            c.snapshot = 2
        }
        if bug == "doubleVote" {
            c.latency = 40;
            c.election = 150;
            c.heartbeat = 55;
            c.jitter = 1;
        }
        out.push(serde_json::json!({"name":name,"config":c}));
    };
    add(
        "Leader crash",
        "none",
        vec![
            fault(585, "crash", 0, 0),
            fault(1240, "restart", 0, 0),
            tx(1050, "add", "T2", -10),
        ],
    );
    add(
        "Partition and recovery",
        "none",
        vec![fault(510, "isolate", 0, 0), fault(1300, "heal", 0, 0)],
    );
    add(
        "Duplicate debit",
        "retry",
        vec![tx(740, "add", "T2", -10), fault(1200, "delay", 2, 20)],
    );
    add(
        "Replica divergence",
        "replica",
        vec![fault(700, "bitFlip", 2, 0)],
    );
    add(
        "Lost acknowledged write",
        "unsafeAck",
        vec![
            fault(540, "isolate", 0, 0),
            fault(605, "crash", 0, 0),
            fault(1320, "restart", 0, 0),
            fault(1350, "heal", 0, 0),
        ],
    );
    add(
        "Competing leaders",
        "doubleVote",
        vec![fault(700, "delay", 0, 22)],
    );
    add(
        "Damaged write-ahead log",
        "uncheckedWal",
        vec![fault(710, "walCorrupt", 3, 0), fault(990, "restart", 3, 0)],
    );
    add(
        "Simultaneous crashes",
        "none",
        vec![
            fault(630, "crash", 1, 0),
            fault(630, "crash", 2, 0),
            fault(630, "crash", 3, 0),
            fault(1020, "restart", 2, 0),
            fault(1170, "restart", 1, 0),
            fault(1320, "restart", 3, 0),
        ],
    );
    add(
        "Stale follower read",
        "stale",
        vec![
            fault(400, "delay", 1, 400),
            Action {
                node: 1,
                ..tx(640, "get", "R", 0)
            },
        ],
    );
    add(
        "Configuration race",
        "blindCas",
        vec![
            Action {
                key: "epoch".into(),
                ..tx(620, "cas", "A", 1)
            },
            Action {
                key: "epoch".into(),
                ..tx(621, "cas", "B", 2)
            },
        ],
    );
    add(
        "Snapshot corruption",
        "uncheckedSnapshot",
        vec![
            fault(930, "snapshotCorrupt", 4, 0),
            fault(1200, "restart", 4, 0),
        ],
    );
    add(
        "Unstable network",
        "none",
        vec![
            fault(380, "loss", 0, 28),
            fault(440, "duplicate", 0, 20),
            fault(460, "reorder", 0, 40),
            fault(1200, "heal", 0, 0),
        ],
    );
    out
}
