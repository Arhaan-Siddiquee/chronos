# Verification record

## Source imports · 22 December 2026

- Imported the full [CHRONOS source revision](https://github.com/Arhaan-Siddiquee/chronos/commit/85a48116dc107800e78f4582df714aea97bbe6f6) as a ZIP in Chromium at 1440 × 900 and 390 × 844. The downloaded reports showed 76 files, 55 checked, 19 other formats, 2 excluded and 19 resolved local imports. The parser reported zero findings. Four scripts needed Node or browser tooling and were marked unsupported. They were also exercised separately in their original environments.
- Imported [is-number](https://github.com/jonschlinkert/is-number/tree/98e8ff1da1a89f93d1397a24d7413ed15421c139) from GitHub in Chromium. The isolated runner passed 111 cases. The public example checkout ZIP, folder and file selection each reproduced two passes and one deliberate failure. A repeated debit left 80 with charge and 90 with chargeOnce.
- Local verification passed 22 Node tests, 8 Rust tests, the isolated PostgreSQL API checks and the desktop and mobile Chromium journeys. The two public sites served the same worker. Anonymous visits to Import project reached the sign-in page. Both public ZIP downloads reproduced the intended failing example.

## 22 December 2026

[Production verification](https://github.com/Arhaan-Siddiquee/chronos/actions/runs/50981344358) checked the live Render revision, 450-event preview, PDF bytes, example, installer digest, health endpoint, allowed origin and HTTP 401 for anonymous run, stream, session and project requests. A separate execution of the same release check passed. A live Chrome check opened the guide and confirmed that Open lab and a direct Builder URL showed sign-in.

[Engine and web CI](https://github.com/Arhaan-Siddiquee/chronos/actions/runs/50981344255) passed dependency and type checks, Rust tests, WebAssembly and IPC comparisons, PostgreSQL API checks and Chromium journeys at 1440 × 900 and 390 × 844. The browser journeys used an isolated API and database. Registration, import, rewind, comparison, save, reload, logout and protected routing were exercised.

Two synthetic production identities were used to test registration, incorrect password rejection, account isolation, project save and reload, ordinary-user admin refusal, signed-in SSE, single-use handoff, a three-seed campaign, archive equivalence and ownership, recovery, token revocation and logout. The same session retrieved the saved cursor after an actual Render API deployment from 65152fd6 to 6909f849. The first cold request previously returned a 502 before recovery.

## Engine evidence

Eight Rust tests and fifteen native/WebAssembly/IPC tests passed. The seed sweep exercised 160 corrected configurations. Five real child-process scenarios were compared with their deterministic traces on Linux. All twelve authenticated production API reports matched the corresponding parsed native reports.

| Workload | Events | Client history | Findings |
| --- | ---: | --- | ---: |
| Leader crash | 450 | passed | 0 |
| Partition and recovery | 425 | incomplete | 0 |
| Duplicate debit | 488 | failed | 19 |
| Replica divergence | 460 | passed | 2 |
| Lost acknowledged write | 410 | failed | 2 |
| Competing leaders | 416 | incomplete | 11 |
| Damaged write-ahead log | 443 | incomplete | 2 |
| Simultaneous crashes | 379 | incomplete | 0 |
| Stale follower read | 407 | failed | 1 |
| Configuration race | 507 | failed | 27 |
| Snapshot corruption | 461 | passed | 1 |
| Unstable network | 439 | passed | 0 |

Findings include downstream evidence and client failures. They are not counts of independent defects. A failed client history is expected for several intentionally faulty examples. For scenario 3 the first signature was Duplicate transaction/[3]/T2 at event 145, 761 ms. The read observed 105. With deduplication enabled the read returned 115 with zero issues. The reducer retained the signature in 389 events from two scheduled actions after ten trials. The three-replica seat example in the usage guide returned 7 and passed the history and convergence checks.

## Windows

[Published installer verification](https://github.com/Arhaan-Siddiquee/chronos/actions/runs/50837993710) downloaded 5,000,412 bytes and matched SHA-256 `242dc6a8c5cdd1eed841af551f0fad82a92aafdfe2cd3fb315be14f2ab42afa4`. Windows Server 2025 installed it, checked file and URI registrations, ran the CLI, launched the desktop app with the two original CHRONOS hosts blocked in WebView2, checked a responsive window, 488 events in SQLite history and resume position 145, closed and uninstalled. This is a targeted offline test. [Windows release CI](https://github.com/Arhaan-Siddiquee/chronos/actions/runs/50836165891) separately built and verified the MSVC NSIS package, created an MSI and published the private release.

## Linux measurements

One native release-build sample on AMD EPYC 7763 processed 220,392 events across 500 leader-crash seeds in 0.448 seconds, about 492,000 events per second including report serialization. The following samples used 20 seconds of virtual time and 128 adds with 128 replies each. Wall time includes CLI start and serialization. CPU time covers the child process. RSS is the maximum child high-water mark reported so far in the benchmark process.

| Replicas | Events | Messages | Disk mutations | Report bytes | Wall ms | CPU ms | Peak KiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3 | 2841 | 2408 | 777 | 719466 | 19.49 | 17.93 | 9088 |
| 5 | 5257 | 4826 | 1295 | 1302307 | 68.66 | 62.72 | 14720 |
| 9 | 10038 | 9610 | 2331 | 2459289 | 84.22 | 76.84 | 23740 |
| 15 | 17424 | 16994 | 3885 | 4263487 | 319.50 | 303.61 | 36820 |

Reproduce with `python3 tests/bench.py` and `target/release/chronos bench 1 500`. Results depend on hardware and workload. The cloud budget includes headroom above the 15-node sample. These are local observations, with no throughput promise for Render or Windows.

## Acceptance coverage

| Original criteria | Evidence or remaining gap |
| --- | --- |
| 1–7 | Live public site, authenticated runs, builder, real messages, elections, transactions and fault traces. |
| 8–12 | Reproduced T2, rewind, reduction with signature and corrected comparison. |
| 13–14 | Two-user ownership checks and saved project restored across a real redeploy. |
| 15–16 | Size rejection, limited execution and desktop fallback. Hard host memory isolation remains unverified. |
| 17–21 | Public download and Windows Server smoke. Desktop resource controls exist. Clean Windows 10/11 and prolonged load tests remain. |
| 22–23 | File and transfer components verified separately. A complete installed URI round trip remains open. |
| 24 | Trusted checkpoint, portable cursor and seed progress are separate mechanisms. Forced-interruption testing remains. |
| 25–26 | Independently hosted services and installer, tested NSIS uninstall. |
| 27 | Major paths have executable checks. See [scope and unverified cases](TASKS.md) for the preview boundaries. |
