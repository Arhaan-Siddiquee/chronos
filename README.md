# CHRONOS

[Open CHRONOS](https://chronos-raft-lab.onrender.com/) · [Field guide](https://chronos-raft-lab.onrender.com/#docs) · [Windows](https://chronos-raft-lab.onrender.com/#download) · [Production](https://github.com/Arhaan-Siddiquee/chronos/deployments) · [Release v0.1.0](https://github.com/Arhaan-Siddiquee/chronos/releases/tag/v0.1.0)

CHRONOS is a deterministic test lab for a replicated key-value store. Schedule a crash, delay a packet or retry a transaction. Replay the exact message order, inspect each replica and check a proposed correction against the same workload.

## Test a source project

[Sign in and import a project](https://chronos-raft-lab.onrender.com/#import). Paste a public GitHub repository URL, choose a ZIP or folder, or select multiple files. No CHRONOS format is required. Source checks and supported synchronous JavaScript or TypeScript tests run inside your browser. Select **Run tests** to see results, then **Report** to export them.

Try the [four-file checkout ZIP](https://chronos-raft-lab.onrender.com/checkout.zip). Two tests should pass and one intentionally fails. Under **Retry check**, run `charge` and then `chargeOnce` with the same inputs. The faulty version leaves 80 after a duplicate payment and the corrected one leaves 90. See [coverage and limits](docs/using-chronos.md#test-a-source-project).

## Try a duplicate payment

1. Download [the example](https://chronos-raft-lab.onrender.com/duplicate-debit.chronos). [Sign in](https://chronos-raft-lab.onrender.com/#lab), or register and keep your recovery code.
2. Choose **Projects → Open scenario**. The browser regenerates the trace locally and jumps to event 145.
3. Inspect replica 3 at 761 ms in **Verification**. The balance starts at 100. A credit of 25 and a debit of 10 should leave 115. The faulty implementation reapplies request T2. The next read observes 105.
4. Run **Minimize failure**. Check the signature, then use **Compare corrected**. The correction recognizes T2 as a retry.
5. In **Builder**, adjust timing or initial state. Keep both T2 payloads identical. Choose **Run** and inspect the new trace. **Save → Export .chronos** creates a portable test.

The example tests one model under one schedule. A successful trace cannot establish that every schedule is safe.

## Choose an execution mode

| Mode | Where computation happens | Storage |
| --- | --- | --- |
| Browser | Rust compiled to WebAssembly in a worker after sign-in | IndexedDB on this device, scoped to account and origin |
| Cloud | Rust on Render, authenticated and bounded | Neon stores saved inputs, cursor and queued campaign archives |
| Desktop | Native Rust workers or isolated replica child processes | Local SQLite and user exports, offline by default |

The Raft simulator accepts **.chronos and JSON** scenarios. You can model operations from another service using synthetic values. The Render API runs Raft simulations. The separate browser runner does not install packages, start services or contact external endpoints from test code. To test your own Rust implementation, use the local [SDK and CLI](docs/development.md).

## Documentation

- [One-page guide](docs/CHRONOS-Quickstart.pdf) and [sample input](examples/duplicate-debit.chronos)
- [Installation, configuration and troubleshooting](docs/using-chronos.md)
- [Authentication, API and administration](docs/api.md)
- [Architecture](ARCHITECTURE.md) and [engineering decisions](DECISIONS.md)
- [Tests and performance](TEST_RESULTS.md), [release notes](PROJECT_STATUS.md) and [limitations](TASKS.md)
- [Contributing](CONTRIBUTING.md)

Source and GitHub Releases are private. Share the public website with visitors. The Windows preview is unsigned.
