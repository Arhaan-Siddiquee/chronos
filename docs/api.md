# Cloud API and operator guide

Base URL [https://chronos-raft-api.onrender.com](https://chronos-raft-api.onrender.com/healthz). Send JSON with Content-Type application/json. Include Authorization with a Bearer session token for protected routes. Never put a token in a URL or commit it. A cold start may require a retry.

| Method and path | Contract |
| --- | --- |
| GET /healthz | Public process health, engine, configured database, free slots and execution limits. This flag alone does not prove a successful database query. |
| POST /v1/auth/register | email and password. Returns email, token and a one-time recovery value. |
| POST /v1/auth/login | email and password. Returns an authenticated session. |
| POST /v1/auth/recover | email, new password and recovery. Rotates the recovery value and revokes old sessions. |
| GET /v1/session | Returns the authenticated account ID and email. |
| POST /v1/logout | Revoke the presented token. |
| POST /v1/run | Send the config object inside a project. Returns events, clients, issues, metrics, linear, convergence, complete and reason. |
| POST /v1/stream | Same input. Consume the response as server-sent events with fetch. Trace chunks contain JSON arrays. Treat disconnection without an end event as incomplete. |
| POST /v1/projects | Upsert name, engine, config and progress for the current user. Returns id. |
| GET /v1/projects?offset=0 | Lists metadata for at most 32 saved projects ordered by recent update. |
| GET or DELETE /v1/projects/{id} | Retrieve or remove an owned project. |
| POST /v1/transfer | Send a project, receive a short-lived chronos URI. |
| POST /v1/redeem | Present the token field from the URI in place of a session. Atomically consumes the five-minute grant. |
| POST or GET /v1/jobs | Create with config and total, or list recent jobs. Five batches per user per rolling day, 1–12 seeds per batch. |
| GET or DELETE /v1/jobs/{id} | Status with summaries, or cancellation between seeds. |
| GET /v1/jobs/{id}/{ordinal} | Read an owned report using a zero-based ordinal. |
| GET /v1/admin | Administrator-only counts and database size. |

A Python client can reuse an existing session in a private environment variable.

```python
import json, os, urllib.request
with open("examples/duplicate-debit.chronos") as source:
    config = json.load(source)["config"]
request = urllib.request.Request(
    "https://chronos-raft-api.onrender.com/v1/run",
    data=json.dumps(config).encode(),
    headers={"Authorization": "Bearer " + os.environ["CHRONOS_TOKEN"],
             "Content-Type": "application/json"})
with urllib.request.urlopen(request, timeout=100) as response:
    report = json.load(response)
print(report["complete"], report["issues"][0]["signature"])
```

Application errors return an error field. The framework and upstream proxy can also return text. Expect 400 for invalid credentials format, 401 for unauthenticated requests, 403 for missing roles, 404 for inaccessible records, 409 for registration conflicts, 413 for excess size or work, 422 for invalid scenarios, 429 for capacity and 503 for unavailable persistence. Rate limits use an in-memory window of 60 seconds with a global 480 requests and per-client limits of 12 authentication or 90 other API requests.

## Administration

No accounts receive automatic elevation. Register normally, confirm the numeric ID returned by your authenticated session, then use the **dedicated CHRONOS Neon SQL Editor** to verify the matching account. Email ownership is not independently verified. Never promote by email alone. Replace both values below with the verified values. A zero-row result means no account changed.

```sql
UPDATE users SET admin = true
WHERE id = 0 AND email = 'replace-with-your-verified-account'
RETURNING id, admin;
```

Open Account → Admin stats. To remove the role use the same predicate and set admin to false. Keep production credentials in the Render service's environment settings. Rotate a database password in Neon and replace DATABASE_URL on the dedicated API, redeploy and verify a private read.

## Service operation

Render builds the static frontend on pushes to main. GitHub's production environment verifies the served revision and smoke checks. The API uses a separate manual deploy from main. Build with `cargo build --release --locked -p chronos-api` and start `./target/release/chronos-api`. The static site and API are separate services. The installer stays on the public distribution host. The private release uses a separate Windows build with its own checksum.

| Environment variable | Meaning |
| --- | --- |
| DATABASE_URL | Pooled Neon PostgreSQL URL with TLS verification. Required for web accounts and protected execution. |
| ORIGINS | Comma-separated exact origins including the web and desktop clients. |
| PORT | Assigned by Render. Local default 8080. |
| CONCURRENCY, MAX_EVENTS, MAX_MS, TRACE_MIB | Defaults 2, 18000, 2500, 48. Rebenchmark before raising them. |
| CHRONOS_API | Optional frontend build-time API origin for isolated tests. |

The API applies [schema.sql](../apps/api/schema.sql) transactionally at startup. Alert on failed deploys, failed database calls, high latency, quota exhaustion and storage growth. Job cleanup removes archives after seven days and audit entries after thirty when the worker wakes. Export critical inputs independently. For accidental changes, restore to an isolated Neon branch within the available history window, verify counts and sample projects, then plan a controlled switch. The initial project reported six hours of history. A restore drill has not been performed.
