# Using CHRONOS

## Web

The public landing animation replays a trace captured from the Rust engine during the build. The docs, downloadable example and installer remain accessible while the API sleeps. Sign in to reach the live lab. The recovery code is displayed once on registration or reset. Put it in a password manager. The account does not support email reset or Google login.

In **Playground**, Space toggles playback, arrow keys move a single event, B bookmarks and F toggles fullscreen. Select a replica to check its role, term, log position and values. A delayed follower may temporarily lag its leader. Use the commit index and check results to interpret differences.

**Builder** supports visual and JSON edits. **Inject fault** and **Transaction** branch from the selected time by replaying modified inputs. Compare aligns traces by virtual time. Save the original before changing the schedule if you need both versions later.

## Test a source project

1. Sign in and open **Test code** or **Projects → Import project**. For a public GitHub repository, enter its root URL and optionally a branch or commit. CHRONOS resolves the revision before it downloads files. GitHub rate limits can apply. For private repositories choose **Folder** or **ZIP archive**. Keep the directory structure intact. **Files** works for a selection in one directory.
2. Inspect **Overview** for skipped files, parser findings and unresolved relative imports. Select a finding to preview source. JavaScript, TypeScript, Python, Java, Rust, HTML, CSS, JSON, YAML and TOML get syntax checks. Relative import checks cover JS and TS. Confirm parser warnings with the project's own compiler.
3. Choose **Run tests** for synchronous JS and TS cases like `tests/cart.test.ts`. The browser runs a QuickJS VM with local modules and a small subset of test, describe, it, assert and expect. It does not install packages or execute package scripts. Async code, third-party dependencies, native processes and DOM, network or database access require your own toolchain. Run the full native suite before shipping.
4. For an operation that should tolerate retries, select **Retry check**. Choose the module and exported function, supply the initial state and request as JSON, then run it. The function must synchronously return the next state. CHRONOS compares the first and second states for this input. Try **Example ZIP** and compare `charge` with `chargeOnce`.
5. Use **Report** to download results. Reports include paths, test output and retry results that may contain private data. Review before sharing. New import, leaving the workspace and reloading discard the source.

Remove secrets and generated folders. Local source checks stay in the browser. GitHub imports read public files directly from GitHub. Limits are 32 MiB per archive, 10,000 entries, 1 MiB per checked file, 16 MiB of source, 180 supported GitHub files or 1,500 local files. Split larger projects by package. The web runner supports up to 40 test files per run. Desktop v0.1.0 supports the Raft workflow only.

## Import and share a Raft scenario

Choose **Projects → Open scenario** or drop a file on the signed-in page. The maximum file size is 16 MiB. The executable configuration must fit the 1 MiB local input envelope. Use synthetic data. Files can contain private keys in the simulated store, transaction values and full traces. Review them before sharing.

A minimal scenario for the built-in store follows.

```json
{
  "format": "chronos/1",
  "engine": "0.1.0",
  "name": "Reserve one seat",
  "progress": 0,
  "config": {
    "nodes": 3,
    "seed": 42,
    "initial": {"seats": 8},
    "duration": 2400,
    "actions": [
      {"at":500,"op":"add","id":"reserve","key":"seats","value":-1},
      {"at":730,"op":"crash","node":0},
      {"at":1300,"op":"restart","node":3},
      {"at":1700,"op":"get","id":"read","key":"seats"}
    ]
  }
}
```

The engine supplies omitted defaults. Node numbers start at 1. For a leader crash, node 0 selects the leader at that time. Inspect the elected ID before choosing which node to restart. An empty links array gives full connectivity. Nonempty links list the allowed directed pairs. A cut affects one direction. Heal restores the initial network.

| Setting | Default | Accepted range or meaning |
| --- | --- | --- |
| nodes, seed | 5, 42 | 3–63 replicas and unsigned 32-bit seed |
| latency, jitter, loss | 8, 5, 0 | 1–500 ms, 0–500 ms and 0–100 percent |
| heartbeat, election | 65, 190 | 10–5000 ms, election greater than heartbeat and at most 20000 ms |
| duration, snapshot | 2600, 8 | 100–3600000 virtual ms and 1–1024 entries |
| convergence, order | 450, fifo | 0–60000 ms and fifo or reverse |
| actions | empty | At most 4096. Use put, get, add or cas with a unique id and key. For cas, set expect and value. Reuse an id only for identical retries. |
| bug | none | retry, stale, doubleVote, unsafeAck, uncheckedWal, uncheckedSnapshot, replica or blindCas select deliberately broken variants |

The [validator](../crates/engine/src/config.rs) defines every field and fault. Compatible imports regenerate the trace from configuration and restore the cursor. Imported results are untrusted. Different versions require explicit replay in the browser. Keep the original file for comparison.

## Cloud and desktop

Choose **Cloud · Render → Run** to submit a configuration. A single run returns a report. **Account → Save to cloud** stores inputs and position. A matching project name replaces the same user's cloud copy. **Open in Desktop** issues a single-use transfer link valid for five minutes. Treat that link as a secret. A file export works without a protocol handler. To return, export from Desktop, import on the web and save to cloud if desired.

Cloud limits are 15 nodes, 20 virtual seconds, 128 actions, 32 initial keys, 225 links, a 256 KiB HTTP body, an estimated 48 MiB trace budget, 18,000 events, a 2.5 second execution budget and two concurrent slots. Workload estimates can reject a run early. A partial result includes a reason. Split campaigns into batches of up to 12 seeds, shorten a scenario, or use Desktop.

## Windows x64 installation

1. Install [Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if missing. Download the [public installer](https://chronos-raft-lab.onrender.com/#download).
2. In PowerShell run `Get-FileHash .\\CHRONOS-0.1.0-x64-setup.exe -Algorithm SHA256`. Compare with the checksum on that page. The unsigned preview may trigger SmartScreen. Only run a file whose origin and integrity you trust.
3. Launch CHRONOS from Start. Open an example without signing in. **Native Rust** uses local CPU and memory. **Local processes** creates a separate journal directory and runs child processes for the replicas.
4. In Settings select Eco, Balanced, Performance or Custom. Reduce workers and retained history for a smaller machine. CPU pacing is approximate. No work runs as a hidden service. Return to Campaigns to resume saved seeds.
5. Export anything important before uninstalling in Settings → Apps. User data remains under `%LOCALAPPDATA%\\dev.chronos.raftlab`. The per-user NSIS installation includes `chronos-cli.exe` under `%LOCALAPPDATA%\\Programs\\CHRONOS`.

## Troubleshooting

- A 502 or slow login can occur on startup. Allow a minute and retry. Static guides and offline Desktop remain usable.
- A 401 indicates a missing or expired session. Sign back in. Recovery invalidates prior sessions.
- A 413 or partial trace calls for a smaller workload. A 429 means a rate, concurrency, storage or daily quota was reached.
- If a project is missing, check the account, browser profile and site origin. Local storage is isolated per origin. An old guest store is not assigned to the next person who registers. Use a saved export or an explicit cloud copy to move between origins.
- A private GitHub URL can return 404 to visitors without repository access. Share the public download page instead.
