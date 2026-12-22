# Architecture

## Execution

The same [Rust engine](crates/engine/src/lib.rs) runs in a browser worker, the Axum service and Tauri. The static build captures the leader crash trace for anonymous playback. The public page plays that trace without starting the interactive lab. The web gateway verifies the session before mounting the workspace. The service independently checks authorization on every protected request. Desktop local execution has no cloud dependency.

Each simulation owns a virtual clock, a seeded xorshift generator, ordered maps and a priority queue keyed by time and a unique sequence. Ordering is stable for ties. Node transitions emit effects. The scheduler handles network delivery, directional partitions, loss, duplication, delay, bandwidth and timers. Independent simulations may run concurrently. A host timeout or resource limit can truncate a trace.

[Raft](crates/engine/src/raft.rs) tracks terms, votes, append operations, quorum commit, snapshots and request deduplication for a static set of replicas. The in-memory adapter models stable media. The [process adapter](crates/cli/src/main.rs) uses child processes, pipes, checksummed disk records and snapshots. The parent controls delivery even when real processes run. Worker restart reconstructs the last valid journal state.

## Source projects in the web workspace

The [importer](apps/web/source.mjs) reads local files and ZIP entries in a dedicated worker. GitHub imports resolve a public commit before retrieving its file tree and supported blobs directly from GitHub. The [checker](apps/web/checks.mjs) parses source and builds a graph of relative imports. The workspace keeps the source in worker memory. No server build or database upload follows an import.

The [test runner](apps/web/isolated.mjs) transforms supported modules and loads each suite into a fresh QuickJS context with a 32 MiB runtime budget and an interrupt deadline. The guest receives local modules and a small test API. It has no host callbacks for browser storage, networking or the filesystem. Test output is untrusted and may contain sensitive data. A report can include paths, assertion messages and retry state. Inspect it before sharing.

The retry check compares two successive states after submitting one request twice. It does not model distributed scheduling. A recognized Raft scenario in the tree can separately open in the simulator.

## Verification and replay

The [checker](crates/engine/src/verify.rs) compares committed entries and state fingerprints at matching indices, tracks leaders by term and checks retries. A separate sequential model searches legal per-key orders with at most 48 operations per key and 50,000 search states. Check pending operations and incomplete or inconclusive outcomes separately. Convergence depends on a quiet recovery interval. Several findings can originate from one faulty transaction.

Events include logical clocks, parent and previous-receiver edges, messages and changed replica views. The browser reconstructs historical views from checkpoints every 128 events. Portable projects retain inputs, engine, cursor, bookmarks and optional results. The UI regenerates traces. The trusted SDK checkpoint also contains the scheduler queue. Reduction tries deleting scheduled actions and reruns to retain the failure signature within a finite search budget.

## Storage and isolation

The simulated store and platform database have separate roles. PostgreSQL stores accounts, hashed tokens, project JSON, leases, compressed campaign reports, summaries and audit history. Queries scope records by authenticated owner. Argon2 handles passwords. The API issues opaque session credentials for up to 24 hours and stores digests. Job workers claim work with row locks and a 30-second lease. The report insert and checkpoint increment commit together. An expired lease can be reclaimed on a subsequent queue wake.

Browser IndexedDB is scoped by site and account. This is local storage accessible to the device owner. Desktop uses SQLite in WAL mode and keeps local process journals separately. Synchronization is explicit. No remote code execution, secret-bearing frontend configuration or background desktop service is required.
