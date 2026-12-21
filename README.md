# CHRONOS

Reproducible failure experiments for Raft clusters. The engine builds as a native library, CLI and WebAssembly module.

Run `cargo run --release -p chronos -- run 1` to inspect the leader-crash trace, or `cargo test --release -p chronos-engine` to run safety and replay checks.
