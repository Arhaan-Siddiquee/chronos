# Remaining work and boundaries

## Verification still needed

- Run the public installer on clean Windows 10 and 11 x64 machines, including WebView2 prerequisites and upgrade behavior. Windows Server 2025 was tested. The MSI was generated and hashed but was not installation-tested.
- Exercise one continuous browser-to-Windows protocol launch, consent, retrieval, edit and browser reimport. The URI registration, single-use grant, browser import, native import and regenerated trace have separate checks.
- Exercise desktop process termination during an active randomized campaign, cloud lease expiry with concurrent cancellation, a Neon restore rehearsal and production load beyond the smoke workloads.

## Current design limits

- Static-membership Raft with numeric single-key transactions. The browser can run supported synchronous JS and TS tests and retry checks in QuickJS. It cannot install project dependencies, boot servers or run arbitrary build pipelines. Use the project toolchain to verify unsupported suites. The SDK is a trusted local Rust interface.
- Media faults operate on a logical disk model. A failed, full, reordered or torn write can fence a replica. Byte-level controller semantics and a production network database are outside this model.
- The UI scrubs a recorded trace and regenerates alternate schedules. Portable replay saves a cursor and inputs. Trusted engine checkpoints include the queue. Cross-version queue migration and arbitrary mid-instruction continuation are unavailable.
- The search, recovery and reduction checks have finite budgets. Reductions remove scheduled actions, with no global minimality claim. Dependency edges support investigation and do not prove causation. A linearizability result alone cannot rule out an internal safety violation.
- Desktop pacing and memory estimates are advisory beyond the bounded engine buffers. Local campaigns stop on leaving the view and can resume saved seeds. SQLite quota does not cap exported files or separate process journals. Large graphs and long traces require further profiling.
- Web authentication uses email and password with a recovery code. No email verification, Google OAuth, third-party security review or encrypted local vault. Protect the browser profile. A public static client can be inspected, while the service enforces cloud authorization.
- Free services can sleep or exhaust shared capacity. No always-on worker, automatic object-store offload, signed installer or unattended updater. Do not enable paid add-ons without authorization.
