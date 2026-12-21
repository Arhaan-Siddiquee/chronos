use chronos_engine::{config::*, *};
fn case(n: usize) -> Config {
    serde_json::from_value(examples()[n - 1]["config"].clone()).unwrap()
}
#[test]
fn deterministic_all() {
    for i in 1..=12 {
        let a = simulate(case(i), 10000).unwrap();
        let b = simulate(case(i), 10000).unwrap();
        assert_eq!(
            serde_json::to_vec(&a).unwrap(),
            serde_json::to_vec(&b).unwrap()
        );
        assert!(a.complete)
    }
}
#[test]
fn retry_and_fault_minimization() {
    for i in [3, 4, 5, 6, 7, 9, 10, 11] {
        let c = case(i);
        let m = minimize(c.clone(), 10000).unwrap();
        assert!(m["verified"] == true);
        let r = simulate(serde_json::from_value(m["config"].clone()).unwrap(), 10000).unwrap();
        assert!(r.issues.iter().any(|x| m["signature"] == x.signature));
        let fixed = simulate(
            Config {
                bug: "none".into(),
                ..c
            },
            10000,
        )
        .unwrap();
        assert!(fixed.issues.is_empty(), "{i} {:?}", fixed.issues)
    }
}
#[test]
fn recover_leader() {
    let r = simulate(case(1), 10000).unwrap();
    assert_eq!(r.metrics.replies, 6);
    assert!(r.metrics.elections.len() >= 2);
    assert_eq!(r.convergence, "passed");
    assert!(r.issues.is_empty())
}
#[test]
fn minority_never_commits() {
    let mut c = case(1);
    c.links = vec![[1, 2], [2, 1]];
    let r = simulate(c, 10000).unwrap();
    assert_eq!(r.metrics.replies, 0);
    assert!(r.metrics.elections.is_empty());
    assert_eq!(r.linear, "incomplete")
}
#[test]
fn reject_invalid() {
    let mut c = case(1);
    c.nodes = 0;
    assert!(Simulation::new(c).is_err());
    let mut c = case(1);
    c.actions[0].op = "external".into();
    assert!(Simulation::new(c).is_err());
    let mut c = case(1);
    c.actions[0].node = 99;
    assert!(Simulation::new(c).is_err())
}
#[test]
fn checkpoint_replay() {
    let mut s = Simulation::new(case(1)).unwrap();
    for _ in 0..120 {
        s.step(&mut Memory).unwrap();
    }
    let json = serde_json::to_vec(&s).unwrap();
    let restored: Simulation = serde_json::from_slice(&json).unwrap();
    assert_eq!(
        serde_json::to_vec(
            &restored
                .run(&mut Memory, 10000, 64 << 20, || false)
                .unwrap()
        )
        .unwrap(),
        serde_json::to_vec(&simulate(case(1), 10000).unwrap()).unwrap()
    )
}
#[test]
fn bounded() {
    let r = simulate(case(1), 10).unwrap();
    assert!(!r.complete);
    assert_eq!(r.events.len(), 10);
    assert_eq!(r.linear, "incomplete")
}
#[test]
fn many_seeds() {
    for seed in 0..160 {
        let mut c = case(1 + seed as usize % 12);
        c.bug = "none".into();
        c.seed = seed;
        c.loss = seed % 25;
        c.snapshot = 1 + seed as usize % 5;
        let r = simulate(c, 10000).unwrap();
        assert!(r.issues.is_empty(), "seed {seed} {:?}", r.issues)
    }
}
