use crate::config::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
#[derive(Serialize, Deserialize, Clone)]
pub struct Rng(pub u32);
impl Rng {
    pub fn next(&mut self, n: u64) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x as u64 % n.max(1)
    }
}
#[derive(Serialize, Deserialize, Clone)]
pub struct Network {
    cut: BTreeSet<(usize, usize)>,
    pub isolated: BTreeSet<usize>,
    loss: u64,
    delay: Vec<u64>,
    dup: u64,
    reorder: u64,
    band: u64,
    free: Vec<u64>,
}
impl Network {
    pub fn new(c: &Config) -> Self {
        let mut cut = BTreeSet::new();
        if !c.links.is_empty() {
            for a in 1..=c.nodes {
                for b in 1..=c.nodes {
                    if a != b && !c.links.contains(&[a, b]) {
                        cut.insert((a, b));
                    }
                }
            }
        }
        Self {
            cut,
            isolated: BTreeSet::new(),
            loss: c.loss as u64,
            delay: vec![0; c.nodes + 1],
            dup: 0,
            reorder: 0,
            band: 0,
            free: vec![0; c.nodes + 1],
        }
    }
    pub fn disrupted(&self) -> bool {
        self.loss > 0
            || !self.cut.is_empty()
            || !self.isolated.is_empty()
            || self.delay.iter().any(|x| *x > 0)
            || self.band > 0
            || self.reorder > 0
    }
    pub fn fault(&mut self, c: &Config, id: usize, a: &Action) -> bool {
        let v = a.value as u64;
        match a.op.as_str() {
            "heal" => *self = Self::new(c),
            "cut" => {
                self.cut.insert((id, a.peer));
            }
            "connect" => {
                self.cut.remove(&(id, a.peer));
            }
            "isolate" => {
                self.isolated.insert(id);
            }
            "loss" => self.loss = v,
            "delay" => self.delay[a.node] = v,
            "duplicate" => self.dup = v,
            "reorder" => self.reorder = v,
            "bandwidth" => self.band = v,
            _ => return false,
        }
        true
    }
    pub fn send(&mut self, c: &Config, r: &mut Rng, at: u64, s: usize, d: usize) -> Vec<u64> {
        if self.isolated.contains(&s)
            || self.isolated.contains(&d)
            || self.cut.contains(&(s, d))
            || r.next(100) < self.loss
        {
            return vec![];
        }
        let mut t =
            at + c.latency + r.next(c.jitter + 1) + self.delay[0] + self.delay[s] + self.delay[d];
        if self.band > 0 {
            t = t.max(self.free[s]);
            self.free[s] = t + 1000u64.div_ceil(self.band)
        }
        if r.next(100) < self.reorder {
            t += c.latency * 5 + r.next(40)
        }
        if r.next(100) < self.dup {
            vec![t, t + 1 + r.next(10)]
        } else {
            vec![t]
        }
    }
}
