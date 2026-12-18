# arrivamail — Rust SDK

Thin async Rust client for [ArrivaMail](https://api.arrivamail.com), the
agent-first email API: create an inbox, use its address in a third-party
signup, and wait for the verification code — no polling, no IMAP.

Built on `reqwest` (rustls, no OpenSSL) + `tokio`. Bodies and responses are
`serde_json::Value` — a deliberately thin client, so the wire shape is the
model. API failures return a typed `ArrivaMailError` carrying
`status / code / message / next_action / request_id / details`, parsed from
the server's `{ error: { … } }` shape. Network failures use
`code = "network_error"`.

## Install

```toml
[dependencies]
arrivamail = "0.1"
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }
serde_json = "1"
```

Or with cargo:

```bash
cargo add arrivamail tokio serde_json
```

## Configuration

| Setting | Constructor | Environment | Default |
|---|---|---|---|
| API key | `ArrivaMailConfig::api_key(…)` | `ARRIVAMAIL_API_KEY` | — (required; missing = typed `missing_api_key` error) |
| Base URL | `ArrivaMailConfig::base_url(…)` | `ARRIVAMAIL_BASE_URL` | `https://api.arrivamail.com` (trailing `/` stripped) |

```rust
use arrivamail::{ArrivaMail, ArrivaMailConfig};

let wm = ArrivaMail::from_env()?; // ARRIVAMAIL_API_KEY / ARRIVAMAIL_BASE_URL
// or explicitly:
let wm = ArrivaMail::new(ArrivaMailConfig::new().api_key("ak_live_…"))?;
```

Every request sends `Authorization: Bearer <key>`. Send/create methods
accept an optional idempotency key (`Option<&str>`, sent as the
`Idempotency-Key` header; replay on the same body, `409
idempotency_conflict` on a different one).

## Golden path (3 calls)

```rust
use serde_json::json;
use arrivamail::{WaitFor, WaitOptions, ArrivaMail};

#[tokio::main]
async fn main() -> Result<(), arrivamail::ArrivaMailError> {
    let wm = ArrivaMail::from_env()?;

    let inbox = wm.create_inbox(json!({}), None).await?;   // call 1 — address is live immediately
    // … use inbox["address"] in a third-party signup …    (no SDK call)
    let result = wm
        .wait_for(inbox["id"].as_str().unwrap(), WaitOptions::new(WaitFor::Code))
        .await?;                                           // call 2 — wait_for_code(…) works too
    println!("code: {}", result["code"]);
    Ok(())
}
```

`wait_for` takes a **total** timeout in seconds (default 60). The server
holds each request at most 120 s, so the client loops, advancing via the
returned cursor. A timeout is a **value**, never an error:
`{ status: "timeout", waited_ms, for, cursor }` — resume with
`WaitOptions::since(cursor)`. On a match:
`{ status: "matched", message, code?, links?, … }`.

## Core surface

| Rust method | REST |
|---|---|
| `create_account(body, idem?)` | `POST /v1/accounts` |
| `create_api_key(body, idem?)` / `list_api_keys()` / `delete_api_key(id)` | `POST\|GET /v1/api-keys`, `DELETE /v1/api-keys/{id}` |
| `create_inbox(body, idem?)` / `list_inboxes()` / `get_inbox(id)` / `delete_inbox(id)` | `POST\|GET /v1/inboxes`, `GET\|DELETE /v1/inboxes/{id}` |
| `list_messages(inbox_id, opts)` | `GET /v1/inboxes/{id}/messages` |
| `get_message(id, mark_read)` | `GET /v1/messages/{id}` |
| `send(SendRequest, idem?)` / `send_json(body, idem?)` | `POST /v1/messages/send` |
| `reply(id, ReplyRequest, idem?)` | `POST /v1/messages/{id}/reply` |
| `wait_for(id, WaitOptions)` / `wait_for_code` / `wait_for_link` / `wait_for_message` | `GET /v1/inboxes/{id}/wait?for=…` |
| `simulate(inbox_id, body)` (test keys only) | `POST /v1/sandbox/inboxes/{id}/simulate` |
| `verification_job(body, idem?)` | `POST /v1/jobs/verification` |
| `check_verification_job(id, body)` | `POST /v1/jobs/verification/{id}/check` |
| `get_job(id)` / `list_jobs()` | `GET /v1/jobs/{id}`, `GET /v1/jobs` |
| `me()` | `GET /v1/me` |
| `usage()` | `GET /v1/me/usage` |
| `usage_summary()` / `usage_jobs()` | `GET /v1/usage`, `GET /v1/usage/jobs` |
| `request(method, path, body?)` / `request_with_idempotency(…)` | any method + path (escape hatch) |

## Smoke test (local app, FAKE transport)

```bash
cd <server-repo>/app
BOOTSTRAP_SECRET=<any-secret> PORT=8799 ARRIVAMAIL_TRANSPORT=fake npx tsx src/server.ts

# in this crate:
ARRIVAMAIL_API_KEY=<that secret> ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799 \
  cargo run --example smoke
# → createInbox → simulate("code") → waitForCode returns 042069 (FAKE transport)
```

The smoke example is env-gated: without `ARRIVAMAIL_API_KEY` it prints a
skip line and exits 0.
