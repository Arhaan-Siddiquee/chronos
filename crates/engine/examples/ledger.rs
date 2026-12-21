use chronos_engine::{config::*, raft::*, sdk::*};
use std::collections::BTreeMap;
#[derive(Default)]
struct Journal(BTreeMap<usize, Disk>);
impl StableStore for Journal {
    fn persist(&mut self, id: usize, _: Clock, d: &Disk) -> Result<(), String> {
        self.0.insert(id, d.clone());
        Ok(())
    }
}
struct DelayWindow;
impl Transport for DelayWindow {
    fn outgoing(&mut self, from: usize, to: usize, at: Clock, msg: Msg) -> Option<Msg> {
        if at.now_ms >= 1250 && at.now_ms < 1350 && from == 1 && to == 2 {
            None
        } else {
            Some(msg)
        }
    }
}
struct BalanceFloor;
impl Invariant for BalanceFloor {
    fn name(&self) -> &str {
        "balance floor"
    }
    fn evaluate(&mut self, at: Clock, nodes: &[Node]) -> Result<(), String> {
        for n in nodes {
            if n.up && n.state.kv.get("balance").is_some_and(|v| *v < 110) {
                if n.state.seen.contains_key("T2") && !n.state.seen.contains_key("T4") {
                    return Err(format!(
                        "N{} at {}ms: balance fell below 110 after debit",
                        n.id, at.now_ms
                    ));
                }
            }
        }
        Ok(())
    }
}
fn main() -> Result<(), String> {
    let mut cfg: Config = serde_json::from_value(examples()[2]["config"].clone()).unwrap();
    for b in ["retry", "none"] {
        cfg.bug = b.into();
        let mut lab = Laboratory {
            replica: Raft,
            storage: Journal::default(),
            network: DelayWindow,
        };
        let result = test(cfg.clone(), &mut lab, &mut [&mut BalanceFloor], 20000)?;
        assert_eq!(result.assertions.is_empty(), b == "none");
        println!(
            "{}: {} application assertions failed, {} durable disks",
            b,
            result.assertions.len(),
            lab.storage.0.len()
        );
    }
    Ok(())
}
