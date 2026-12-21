//! Typed interfaces for trusted, local experiments.
use crate::{
    config::{Config, VERSION},
    raft::{Disk, Effect, Msg, Node},
    Adapter, Report, Simulation,
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy)]
pub struct Clock {
    pub now_ms: u64,
    pub election_delay_ms: u64,
}
pub trait StableStore {
    fn persist(&mut self, replica: usize, at: Clock, disk: &Disk) -> Result<(), String>;
}
pub trait Transport {
    fn outgoing(&mut self, from: usize, to: usize, at: Clock, message: Msg) -> Option<Msg>;
}
pub trait Replica {
    fn deliver(
        &mut self,
        node: &mut Node,
        settings: &Config,
        at: Clock,
        source: usize,
        message: Msg,
    ) -> Vec<Effect>;
}
pub struct Raft;
impl Replica for Raft {
    fn deliver(
        &mut self,
        node: &mut Node,
        settings: &Config,
        at: Clock,
        source: usize,
        message: Msg,
    ) -> Vec<Effect> {
        node.handle(settings, at.now_ms, at.election_delay_ms, source, message)
    }
}
pub struct Laboratory<R, S, T> {
    pub replica: R,
    pub storage: S,
    pub network: T,
}
impl<R: Replica, S: StableStore, T: Transport> Adapter for Laboratory<R, S, T> {
    fn dispatch(
        &mut self,
        node: &mut Node,
        c: &Config,
        at: u64,
        timeout: u64,
        from: usize,
        msg: Msg,
    ) -> Result<Vec<Effect>, String> {
        let time = Clock {
            now_ms: at,
            election_delay_ms: timeout,
        };
        let old = node.disk.clone();
        let outputs = self.replica.deliver(node, c, time, from, msg);
        if node.disk != old {
            self.storage.persist(node.id, time, &node.disk)?
        }
        Ok(outputs
            .into_iter()
            .filter_map(|output| match output {
                Effect::Send(to, m) => self
                    .network
                    .outgoing(node.id, to, time, m)
                    .map(|m| Effect::Send(to, m)),
                other => Some(other),
            })
            .collect())
    }
}
#[derive(Serialize, Deserialize)]
pub struct Assertion {
    pub name: String,
    pub event: usize,
    pub evidence: String,
}
pub trait Invariant {
    fn evaluate(&mut self, at: Clock, replicas: &[Node]) -> Result<(), String>;
    fn name(&self) -> &str;
}
#[derive(Serialize, Deserialize)]
pub struct TestResult {
    pub report: Report,
    pub assertions: Vec<Assertion>,
}
pub fn test(
    c: Config,
    adapter: &mut dyn Adapter,
    checks: &mut [&mut dyn Invariant],
    limit: usize,
) -> Result<TestResult, String> {
    let mut state = Simulation::new(c)?;
    let mut assertions = vec![];
    while state.events.len() < limit
        && state.approx + state.queue.len() * 3200 < 96 << 20
        && state.step(adapter)?
    {
        let at = Clock {
            now_ms: state.metrics.time,
            election_delay_ms: 0,
        };
        for check in &mut *checks {
            if let Err(evidence) = check.evaluate(at, &state.nodes[1..]) {
                if !assertions
                    .iter()
                    .any(|x: &Assertion| x.name == check.name())
                {
                    assertions.push(Assertion {
                        name: check.name().into(),
                        event: state.events.len(),
                        evidence,
                    })
                }
            }
        }
    }
    let report = state.run(adapter, limit, 96 << 20, || false)?;
    Ok(TestResult { report, assertions })
}
#[derive(Serialize, Deserialize)]
pub struct Checkpoint {
    engine: String,
    state: Simulation,
}
impl Checkpoint {
    pub fn take(state: &Simulation) -> Self {
        Self {
            engine: VERSION.into(),
            state: state.clone(),
        }
    }
    /// Restore only checkpoints produced in a trusted process. Public imports replay declarative inputs.
    pub fn resume(self) -> Result<Simulation, String> {
        if self.engine != VERSION {
            return Err("Checkpoint requires the original engine".into());
        }
        self.state.c.validate()?;
        Ok(self.state)
    }
}
