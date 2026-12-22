# Contributing

Use a branch and a pull request. Follow the [local build](docs/development.md), format Rust with cargo fmt, and use Prettier on the web sources. Test against an isolated PostgreSQL database. The integration script creates users and records. Never point it at production.

Include a failing seed or minimal declarative project for an engine fix. Run the Rust, native/WASM, IPC and browser tests. Mark behavior-changing engine changes with a new version and document compatibility. Check dark and light layouts, keyboard control, mobile and reduced motion for UI changes.

Do not submit real user traces, credentials, connection strings or generated installer files. For release changes, update the tag, filenames, website metadata and checksum pin together. Verify the distributed binary on a clean Windows runner. Report security concerns directly to the repository owner without publicly posting sensitive material.
