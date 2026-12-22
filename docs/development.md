# CLI and local SDK

Use stable Rust with the wasm32-unknown-unknown target, Node 24 and PostgreSQL 17. The desktop package has its own Cargo workspace and lockfile. A Windows build also needs MSVC, the Windows SDK, WebView2 and NSIS.

```sh
rustup target add wasm32-unknown-unknown
npm ci
cargo test --locked --release -p chronos-engine
cargo build --locked --release -p chronos
npm run build
npm test
cargo run --locked --release -p chronos-engine --example ledger
```

## Command line

Run from the repository root. On Windows substitute the installed chronos-cli.exe path.

```sh
target/release/chronos examples
target/release/chronos run examples/duplicate-debit.chronos > trace.json
target/release/chronos minimize 3 > reduction.json
target/release/chronos check 1
target/release/chronos local 1 new-cluster-directory > process-trace.json
target/release/chronos bench 1 500
```

Inputs are scenario numbers 1–12 or a JSON configuration or project. Use a fresh directory for each local cluster. Check exits 2 on violations, an incomplete execution or a linearizability outcome other than passed. Check the separate convergence field when recovery is a release condition. A reduction includes its candidate configuration and statistics. Verify the signature before committing a regression fixture.

## Integrate a Rust module

Start from [the ledger example](../crates/engine/examples/ledger.rs). It adds an application-specific balance floor during the T2–T4 interval. It runs the retry bug and corrected model under the same inputs. One assertion fires in the faulty variant and none in the corrected run.

1. Add a local path dependency on [chronos-engine](../crates/engine). Create a Config from a known workload and validate it.
2. Implement Replica::deliver for the node transition, StableStore::persist for mutations and Transport::outgoing to observe, alter or drop a message. Use Clock for virtual time. Keep ordering and all choices deterministic. The traits are typed against the bundled Node, Disk and Msg types. An unrelated protocol needs an adapter or type extensions.
3. Assemble Laboratory and implement Invariant::evaluate. Return an error describing a counterexample. sdk::test records the first failure per named check along with the engine report.
4. Use Simulation::step and sdk::Checkpoint in trusted code to resume a scheduler. External adapter state requires its own snapshot. Never deserialize raw scheduler state from untrusted project files.
5. Run the example in CI. Assert the expected findings and completeness. Keep the seed, engine revision and input file with each failure.

The public service never compiles user code. Translate a relevant operation history into declarative actions when a model-level test is sufficient.
