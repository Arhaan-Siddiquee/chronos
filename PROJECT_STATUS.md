# CHRONOS release notes

## Web update · 22 December 2026

[Production](https://chronos-raft-lab.onrender.com/) now builds from the private repository on Render. The production workflow verifies the exact frontend revision, public assets, download digest, configured API and anonymous refusals. The API is deployed separately. The [original distribution site](https://chronos-raft-lab.divinejelly32768.chatgpt.site) was updated with the same authenticated UI.

- [Test code](https://chronos-raft-lab.onrender.com/#import) accepts a public GitHub link, ZIP, folder or multi-file selection after sign-in. See [supported tests and limits](docs/using-chronos.md#test-a-source-project). The example checkout project deliberately contains a failing test.
- Public pages include a recorded leader crash animation, searchable field guide, tested retry scenario, one-page PDF and installer.
- Web experiments, projects, streams and campaigns require a session. Browser storage is separated by account. Existing anonymous browser stores are not automatically assigned to a user.
- The dedicated Singapore Neon database runs PostgreSQL 17. A test session and a project at event 145 survived the authenticated API rollout. Two synthetic test users remain in the database after testing.
- Free-tier cold starts can produce short outages. The deployment does not depend on a user laptop.

## Desktop preview 0.1.0 · 21 December 2026

The [private release](https://github.com/Arhaan-Siddiquee/chronos/releases/tag/v0.1.0) contains Windows x64 NSIS and MSI builds with checksums. The public NSIS is a separately built, tested Windows GNU package. Its checksum differs from the MSVC package. Use each download's matching checksum. The public build contains the native engine, CLI, SQLite, file association, custom URI handler and uninstaller. It predates the updated web documentation and remains offline-capable. Sign in under Account for cloud actions.

See [tests](TEST_RESULTS.md) and [open work](TASKS.md) before adopting the preview.
