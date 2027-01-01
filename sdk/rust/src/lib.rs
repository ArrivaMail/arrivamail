//! ArrivaMail Rust SDK — thin async client (reqwest + tokio, rustls).
//!
//! ```no_run
//! use serde_json::json;
//! use arrivamail::{WaitFor, WaitOptions, ArrivaMail};
//!
//! # async fn run() -> Result<(), arrivamail::ArrivaMailError> {
//! let wm = ArrivaMail::from_env()?;
//! let inbox = wm.create_inbox(json!({}), None).await?;              // call 1
//! // … use inbox["address"] in a third-party signup …
//! let result = wm.wait_for(inbox["id"].as_str().unwrap(), WaitOptions::new(WaitFor::Code)).await?; // call 2
//! println!("{}", result["code"]);
//! # Ok(())
//! # }
//! ```
//!
//! Every method mirrors one REST route (see `app/openapi.json` and
//! `sdk/SDK_CONTRACT.md`). Bodies and responses are [`serde_json::Value`]:
//! this is deliberately a thin client, so the wire shape is the model.
//! API errors are returned as [`ArrivaMailError`], carrying the server's
//! typed error shape `{ error: { code, message, next_action, request_id,
//! details? } }` — never a raw HTTP error.

use std::collections::BTreeMap;
use std::fmt;
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};

pub const DEFAULT_BASE_URL: &str = "https://api.arrivamail.com";

// ---------------------------------------------------------------------------
// Typed error
// ---------------------------------------------------------------------------

/// Typed ArrivaMail error, parsed from `{ "error": { … } }` response bodies.
///
/// Network failures use `code == "network_error"` and `status == 0`.
#[derive(Debug, Clone, PartialEq)]
pub struct ArrivaMailError {
    /// HTTP status, or 0 for a network / client-side failure.
    pub status: u16,
    pub code: String,
    pub message: String,
    pub next_action: Option<String>,
    pub request_id: Option<String>,
    pub details: Option<Value>,
}

impl ArrivaMailError {
    pub fn new(status: u16, code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            status,
            code: code.into(),
            message: message.into(),
            next_action: None,
            request_id: None,
            details: None,
        }
    }

    pub fn missing_api_key() -> Self {
        let mut e = Self::new(
            0,
            "missing_api_key",
            "ArrivaMail: api_key is required (an ak_live_… / ak_test_… key, an inbox token, or the bootstrap secret).",
        );
        e.next_action = Some(
            "Pass api_key in ArrivaMailConfig or set the ARRIVAMAIL_API_KEY environment variable."
                .to_string(),
        );
        e
    }

    pub fn network(message: impl Into<String>) -> Self {
        let mut e = Self::new(0, "network_error", message);
        e.next_action = Some("Check base_url / network and retry.".to_string());
        e
    }

    fn from_error_body(status: u16, method: &str, path: &str, body: &Value) -> Self {
        let err = body.get("error").cloned().unwrap_or(Value::Null);
        let s = |k: &str| err.get(k).and_then(Value::as_str).map(str::to_string);
        Self {
            status,
            code: s("code").unwrap_or_else(|| format!("http_{status}")),
            message: s("message")
                .unwrap_or_else(|| format!("ArrivaMail: HTTP {status} on {method} {path}")),
            next_action: s("next_action"),
            request_id: s("request_id"),
            details: err.get("details").cloned(),
        }
    }
}

impl fmt::Display for ArrivaMailError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "ArrivaMailError[{}]: {}", self.code, self.message)?;
        if self.status != 0 {
            write!(f, " (HTTP {})", self.status)?;
        }
        if let Some(next) = &self.next_action {
            write!(f, " Next: {next}")?;
        }
        if let Some(id) = &self.request_id {
            write!(f, " [request_id={id}]")?;
        }
        Ok(())
    }
}

impl std::error::Error for ArrivaMailError {}

pub type Result<T> = std::result::Result<T, ArrivaMailError>;

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/// Client configuration. Explicit values win; otherwise the
/// `ARRIVAMAIL_API_KEY` / `ARRIVAMAIL_BASE_URL` environment variables are used,
/// and the base URL falls back to [`DEFAULT_BASE_URL`].
#[derive(Debug, Clone, Default)]
pub struct ArrivaMailConfig {
    pub api_key: Option<String>,
    pub base_url: Option<String>,
}

impl ArrivaMailConfig {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn api_key(mut self, api_key: impl Into<String>) -> Self {
        self.api_key = Some(api_key.into());
        self
    }

    pub fn base_url(mut self, base_url: impl Into<String>) -> Self {
        self.base_url = Some(base_url.into());
        self
    }
}

// ---------------------------------------------------------------------------
// Option types
// ---------------------------------------------------------------------------

/// What [`ArrivaMail::wait_for`] should wait for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum WaitFor {
    #[default]
    Message,
    Code,
    Link,
}

impl WaitFor {
    pub fn as_str(&self) -> &'static str {
        match self {
            WaitFor::Message => "message",
            WaitFor::Code => "code",
            WaitFor::Link => "link",
        }
    }
}

/// Options for the wait loop. `timeout_secs` is a **total** budget
/// (default 60 s): the client re-holds in ≤120 s slices, advancing via the
/// returned cursor, and a timeout is returned as a value, never an error.
#[derive(Debug, Clone)]
pub struct WaitOptions {
    pub wait_for: WaitFor,
    pub timeout_secs: u64,
    pub from_contains: Option<String>,
    pub subject_contains: Option<String>,
    pub since: Option<String>,
}

impl WaitOptions {
    pub fn new(wait_for: WaitFor) -> Self {
        Self {
            wait_for,
            timeout_secs: 60,
            from_contains: None,
            subject_contains: None,
            since: None,
        }
    }

    pub fn timeout_secs(mut self, secs: u64) -> Self {
        self.timeout_secs = secs;
        self
    }

    pub fn from_contains(mut self, v: impl Into<String>) -> Self {
        self.from_contains = Some(v.into());
        self
    }

    pub fn subject_contains(mut self, v: impl Into<String>) -> Self {
        self.subject_contains = Some(v.into());
        self
    }

    pub fn since(mut self, v: impl Into<String>) -> Self {
        self.since = Some(v.into());
        self
    }
}

/// Filters for [`ArrivaMail::list_messages`].
#[derive(Debug, Clone, Default)]
pub struct ListMessagesOptions {
    pub direction: Option<String>,
    pub unread: Option<bool>,
    pub label: Option<String>,
    pub from_contains: Option<String>,
    pub subject_contains: Option<String>,
    pub q: Option<String>,
    pub limit: Option<u64>,
    pub include_held: Option<bool>,
}

/// Body for [`ArrivaMail::send`]. `to` accepts a string or an array of
/// addresses (any JSON value). Extra server fields go in `extra`.
#[derive(Debug, Clone, Default, Serialize)]
pub struct SendRequest {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from_inbox_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    pub to: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subject: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub html: Option<String>,
    #[serde(flatten)]
    pub extra: BTreeMap<String, Value>,
}

impl SendRequest {
    pub fn new(to: impl Into<Value>) -> Self {
        Self {
            to: to.into(),
            ..Default::default()
        }
    }
}

/// Body for [`ArrivaMail::reply`].
#[derive(Debug, Clone, Default, Serialize)]
pub struct ReplyRequest {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub html: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub reply_all: bool,
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
pub struct ArrivaMail {
    api_key: String,
    base_url: String,
    http: reqwest::Client,
    /// Per inbox created by this client: the instant after which mail is
    /// new. Starts at creation and moves to each message a wait returns, so
    /// a code that lands before the wait begins is never missed and a code
    /// already returned is never returned twice.
    marks: std::sync::Arc<std::sync::Mutex<std::collections::HashMap<String, String>>>,
}

impl ArrivaMail {
    /// Build a client from explicit config + environment fallbacks.
    /// A missing API key is a typed `missing_api_key` error.
    pub fn new(config: ArrivaMailConfig) -> Result<Self> {
        let api_key = config
            .api_key
            .filter(|k| !k.is_empty())
            .or_else(|| std::env::var("ARRIVAMAIL_API_KEY").ok())
            .filter(|k| !k.is_empty())
            .ok_or_else(ArrivaMailError::missing_api_key)?;
        let base_url = config
            .base_url
            .filter(|u| !u.is_empty())
            .or_else(|| std::env::var("ARRIVAMAIL_BASE_URL").ok())
            .filter(|u| !u.is_empty())
            .unwrap_or_else(|| DEFAULT_BASE_URL.to_string());
        let secure = reqwest::Url::parse(&base_url)
            .map(|u| {
                let local = matches!(u.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
                u.scheme() == "https" || (u.scheme() == "http" && local)
            })
            .unwrap_or(false);
        if !secure {
            let mut e = ArrivaMailError::new(
                0,
                "insecure_base_url",
                "ArrivaMail: base_url must use https (plain http is accepted only for localhost), so an API key is never sent unencrypted.",
            );
            e.next_action = Some("Use https://api.arrivamail.com.".to_string());
            return Err(e);
        }
        // A single hold can last 120 s, so the per-request timeout must
        // comfortably exceed that.
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(140))
            // The API never redirects; a 3xx is an error, so the key can
            // never follow one to another host.
            .redirect(reqwest::redirect::Policy::none())
            .user_agent(concat!("arrivamail-rust/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|e| {
                ArrivaMailError::network(format!("ArrivaMail: failed to build HTTP client: {e}"))
            })?;
        Ok(Self {
            api_key,
            base_url: base_url.trim_end_matches('/').to_string(),
            http,
            marks: Default::default(),
        })
    }

    /// Build a client purely from `ARRIVAMAIL_API_KEY` / `ARRIVAMAIL_BASE_URL`.
    pub fn from_env() -> Result<Self> {
        Self::new(ArrivaMailConfig::new())
    }

    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    // -- transport ---------------------------------------------------------

    /// Generic escape hatch: any method + path from the API registry.
    pub async fn request(&self, method: &str, path: &str, body: Option<Value>) -> Result<Value> {
        self.request_with_idempotency(method, path, body, None)
            .await
    }

    /// [`ArrivaMail::request`] with an optional `Idempotency-Key` header.
    pub async fn request_with_idempotency(
        &self,
        method: &str,
        path: &str,
        body: Option<Value>,
        idempotency_key: Option<&str>,
    ) -> Result<Value> {
        let method_upper = method.to_ascii_uppercase();
        let verb = reqwest::Method::from_bytes(method_upper.as_bytes()).map_err(|_| {
            ArrivaMailError::new(
                0,
                "validation_failed",
                format!("ArrivaMail: invalid HTTP method {method:?}"),
            )
        })?;
        let url = format!("{}{}", self.base_url, path);
        let mut req = self.http.request(verb, &url).bearer_auth(&self.api_key);
        if let Some(key) = idempotency_key {
            req = req.header("Idempotency-Key", key);
        }
        if let Some(body) = body {
            req = req.json(&body);
        }
        let res = req.send().await.map_err(|e| {
            ArrivaMailError::network(format!("ArrivaMail: request to {path} failed: {e}"))
        })?;
        let status = res.status().as_u16();
        let text = res.text().await.map_err(|e| {
            ArrivaMailError::network(format!(
                "ArrivaMail: reading response from {path} failed: {e}"
            ))
        })?;
        let data: Value = if text.trim().is_empty() {
            Value::Null
        } else {
            serde_json::from_str(&text).unwrap_or(Value::Null)
        };
        if !(200..300).contains(&status) {
            return Err(ArrivaMailError::from_error_body(
                status,
                &method_upper,
                path,
                &data,
            ));
        }
        Ok(data)
    }

    async fn get(&self, path: &str) -> Result<Value> {
        self.request("GET", path, None).await
    }

    async fn post(&self, path: &str, body: Value, idempotency_key: Option<&str>) -> Result<Value> {
        self.request_with_idempotency("POST", path, Some(body), idempotency_key)
            .await
    }

    // -- accounts & API keys -------------------------------------------------

    /// `POST /v1/accounts`
    pub async fn create_account(
        &self,
        body: Value,
        idempotency_key: Option<&str>,
    ) -> Result<Value> {
        self.post("/v1/accounts", body, idempotency_key).await
    }

    /// `POST /v1/api-keys`
    pub async fn create_api_key(
        &self,
        body: Value,
        idempotency_key: Option<&str>,
    ) -> Result<Value> {
        self.post("/v1/api-keys", body, idempotency_key).await
    }

    /// `GET /v1/api-keys`
    pub async fn list_api_keys(&self) -> Result<Value> {
        self.get("/v1/api-keys").await
    }

    /// `DELETE /v1/api-keys/{id}`
    pub async fn delete_api_key(&self, id: &str) -> Result<Value> {
        self.request("DELETE", &format!("/v1/api-keys/{}", enc(id)), None)
            .await
    }

    // -- inboxes ---------------------------------------------------------------

    /// `POST /v1/inboxes` → `{ id, address, inbox_token, expires_at, … }`.
    /// The address is live immediately.
    pub async fn create_inbox(&self, body: Value, idempotency_key: Option<&str>) -> Result<Value> {
        let inbox = self.post("/v1/inboxes", body, idempotency_key).await?;
        self.mark(&inbox["id"], &inbox["created_at"]);
        Ok(inbox)
    }

    fn mark(&self, inbox_id: &Value, at: &Value) {
        if let (Some(id), Some(at)) = (inbox_id.as_str(), at.as_str()) {
            let mut m = self.marks.lock().unwrap_or_else(|p| p.into_inner());
            if m.len() >= 10_000 {
                m.clear();
            }
            m.insert(id.to_string(), at.to_string());
        }
    }

    fn mark_of(&self, inbox_id: &str) -> Option<String> {
        let m = self.marks.lock().unwrap_or_else(|p| p.into_inner());
        m.get(inbox_id).cloned()
    }

    /// `GET /v1/inboxes` → `{ data: [inbox…], next_cursor }`
    pub async fn list_inboxes(&self) -> Result<Value> {
        self.get("/v1/inboxes").await
    }

    /// `GET /v1/inboxes/{id}`
    pub async fn get_inbox(&self, inbox_id: &str) -> Result<Value> {
        self.get(&format!("/v1/inboxes/{}", enc(inbox_id))).await
    }

    /// `DELETE /v1/inboxes/{id}` → `{ deleted: true }`
    pub async fn delete_inbox(&self, inbox_id: &str) -> Result<Value> {
        self.request("DELETE", &format!("/v1/inboxes/{}", enc(inbox_id)), None)
            .await
    }

    // -- messages ----------------------------------------------------------------

    /// `GET /v1/inboxes/{id}/messages` → `{ data: [summary…], next_cursor, total }`
    pub async fn list_messages(&self, inbox_id: &str, opts: ListMessagesOptions) -> Result<Value> {
        let mut params: Vec<(String, String)> = Vec::new();
        if let Some(v) = opts.direction {
            params.push(("direction".into(), v));
        }
        if let Some(v) = opts.unread {
            params.push(("unread".into(), v.to_string()));
        }
        if let Some(v) = opts.label {
            params.push(("label".into(), v));
        }
        if let Some(v) = opts.from_contains {
            params.push(("from_contains".into(), v));
        }
        if let Some(v) = opts.subject_contains {
            params.push(("subject_contains".into(), v));
        }
        if let Some(v) = opts.q {
            params.push(("q".into(), v));
        }
        if let Some(v) = opts.limit {
            params.push(("limit".into(), v.to_string()));
        }
        if let Some(v) = opts.include_held {
            params.push(("include_held".into(), v.to_string()));
        }
        self.get(&format!(
            "/v1/inboxes/{}/messages{}",
            enc(inbox_id),
            qs(&params)
        ))
        .await
    }

    /// `GET /v1/messages/{id}` — full message (marks read unless `mark_read == Some(false)`).
    pub async fn get_message(&self, message_id: &str, mark_read: Option<bool>) -> Result<Value> {
        let mut params: Vec<(String, String)> = Vec::new();
        if mark_read == Some(false) {
            params.push(("mark_read".into(), "false".into()));
        }
        self.get(&format!("/v1/messages/{}{}", enc(message_id), qs(&params)))
            .await
    }

    /// `POST /v1/messages/send` — body: `from_inbox_id` or `from`, plus
    /// `to`, `subject`, `text`/`html`.
    pub async fn send(&self, body: SendRequest, idempotency_key: Option<&str>) -> Result<Value> {
        let body = serde_json::to_value(body).map_err(|e| {
            ArrivaMailError::new(
                0,
                "validation_failed",
                format!("ArrivaMail: send body: {e}"),
            )
        })?;
        self.post("/v1/messages/send", body, idempotency_key).await
    }

    /// `POST /v1/messages/send` from a raw JSON body (escape-hatch form of [`ArrivaMail::send`]).
    pub async fn send_json(&self, body: Value, idempotency_key: Option<&str>) -> Result<Value> {
        self.post("/v1/messages/send", body, idempotency_key).await
    }

    /// `POST /v1/messages/{id}/reply` — threading is set server-side.
    pub async fn reply(
        &self,
        message_id: &str,
        body: ReplyRequest,
        idempotency_key: Option<&str>,
    ) -> Result<Value> {
        let body = serde_json::to_value(body).map_err(|e| {
            ArrivaMailError::new(
                0,
                "validation_failed",
                format!("ArrivaMail: reply body: {e}"),
            )
        })?;
        self.post(
            &format!("/v1/messages/{}/reply", enc(message_id)),
            body,
            idempotency_key,
        )
        .await
    }

    // -- wait ----------------------------------------------------------------------

    /// `GET /v1/inboxes/{id}/wait?for=…` — block for a matching inbound message.
    ///
    /// The server holds each request at most 120 s, so this loops with
    /// `hold = min(120, remaining)`, advancing with the returned `cursor`
    /// as `since`, until matched or the total deadline passes. A timeout
    /// is a **result**, never an error:
    /// `{ status: "timeout", waited_ms, for, cursor }` — resumable via
    /// `since: cursor`. On a match:
    /// `{ status: "matched", message, code?, links?, … }`.
    pub async fn wait_for(&self, inbox_id: &str, opts: WaitOptions) -> Result<Value> {
        if inbox_id.is_empty() {
            let mut e =
                ArrivaMailError::new(0, "validation_failed", "wait_for: inbox_id is required.");
            e.next_action = Some("Pass the id returned by create_inbox().".to_string());
            return Err(e);
        }
        let total = opts.timeout_secs.max(1);
        let deadline = tokio::time::Instant::now() + Duration::from_secs(total);
        let mut cursor: Option<String> = opts.since.clone().or_else(|| self.mark_of(inbox_id));
        #[allow(unused_assignments)]
        let mut last: Option<Value> = None;
        loop {
            let now = tokio::time::Instant::now();
            let remaining_s = if deadline > now {
                (deadline - now).as_secs_f64().ceil() as u64
            } else {
                0
            };
            let hold_s = remaining_s.min(120).max(1);
            let mut params: Vec<(String, String)> = vec![
                ("for".into(), opts.wait_for.as_str().to_string()),
                ("timeout".into(), hold_s.to_string()),
            ];
            if let Some(c) = &cursor {
                params.push(("since".into(), c.clone()));
            }
            if let Some(v) = &opts.from_contains {
                params.push(("from_contains".into(), v.clone()));
            }
            if let Some(v) = &opts.subject_contains {
                params.push(("subject_contains".into(), v.clone()));
            }
            let result = self
                .get(&format!(
                    "/v1/inboxes/{}/wait{}",
                    enc(inbox_id),
                    qs(&params)
                ))
                .await?;
            if result.get("status").and_then(Value::as_str) == Some("matched") {
                if self.mark_of(inbox_id).is_some() {
                    self.mark(&json!(inbox_id), &result["message"]["received_at"]);
                }
                return Ok(result);
            }
            if let Some(c) = result.get("cursor").and_then(Value::as_str) {
                cursor = Some(c.to_string());
            }
            last = Some(result);
            if tokio::time::Instant::now() >= deadline {
                return Ok(last.unwrap_or_else(|| {
                    json!({
                        "status": "timeout",
                        "waited_ms": total * 1000,
                        "for": opts.wait_for.as_str(),
                        "cursor": cursor,
                    })
                }));
            }
            // If the server answered early, pause before asking again.
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
    }

    /// Convenience over [`ArrivaMail::wait_for`] with `for = "code"`.
    pub async fn wait_for_code(&self, inbox_id: &str, opts: WaitOptions) -> Result<Value> {
        self.wait_for(
            inbox_id,
            WaitOptions {
                wait_for: WaitFor::Code,
                ..opts
            },
        )
        .await
    }

    /// Convenience over [`ArrivaMail::wait_for`] with `for = "link"`.
    pub async fn wait_for_link(&self, inbox_id: &str, opts: WaitOptions) -> Result<Value> {
        self.wait_for(
            inbox_id,
            WaitOptions {
                wait_for: WaitFor::Link,
                ..opts
            },
        )
        .await
    }

    /// Convenience over [`ArrivaMail::wait_for`] with `for = "message"`.
    pub async fn wait_for_message(&self, inbox_id: &str, opts: WaitOptions) -> Result<Value> {
        self.wait_for(
            inbox_id,
            WaitOptions {
                wait_for: WaitFor::Message,
                ..opts
            },
        )
        .await
    }

    // -- sandbox (test keys only) ---------------------------------------------------

    /// `POST /v1/sandbox/inboxes/{id}/simulate` — scenario `"code"` yields
    /// the deterministic code `042069` by default.
    pub async fn simulate(&self, inbox_id: &str, body: Value) -> Result<Value> {
        let mut body = if body.is_null() { json!({}) } else { body };
        if body.get("scenario").is_none() {
            body["scenario"] = json!("code");
        }
        self.post(
            &format!("/v1/sandbox/inboxes/{}/simulate", enc(inbox_id)),
            body,
            None,
        )
        .await
    }

    // -- verification jobs -------------------------------------------------------------

    /// `POST /v1/jobs/verification`
    pub async fn verification_job(
        &self,
        body: Value,
        idempotency_key: Option<&str>,
    ) -> Result<Value> {
        self.post("/v1/jobs/verification", body, idempotency_key)
            .await
    }

    /// `POST /v1/jobs/verification/{id}/check`
    pub async fn check_verification_job(&self, job_id: &str, body: Value) -> Result<Value> {
        self.post(
            &format!("/v1/jobs/verification/{}/check", enc(job_id)),
            body,
            None,
        )
        .await
    }

    /// `GET /v1/jobs/{id}`
    pub async fn get_job(&self, job_id: &str) -> Result<Value> {
        self.get(&format!("/v1/jobs/{}", enc(job_id))).await
    }

    /// `GET /v1/jobs`
    pub async fn list_jobs(&self) -> Result<Value> {
        self.get("/v1/jobs").await
    }

    // -- account / usage -------------------------------------------------------------------

    /// `GET /v1/me`
    pub async fn me(&self) -> Result<Value> {
        self.get("/v1/me").await
    }

    /// `GET /v1/me/usage` → `{ account_id, usage, counts, caps, events_recorded }`
    pub async fn usage(&self) -> Result<Value> {
        self.get("/v1/me/usage").await
    }

    /// `GET /v1/usage`
    pub async fn usage_summary(&self) -> Result<Value> {
        self.get("/v1/usage").await
    }

    /// `GET /v1/usage/jobs`
    pub async fn usage_jobs(&self) -> Result<Value> {
        self.get("/v1/usage/jobs").await
    }

    // -- 2026-12-16 SDK refresh: provision / claim / webhooks / migrate / compare --
    // The provision, claim-token and compare routes are public by design
    // (the server ignores any Authorization header on them); the
    // claim-session methods must be called on a client constructed with
    // the SPONSOR SESSION token as its key.

    /// Step 0 of the golden path: `POST /v1/sandbox/provision` with NO
    /// credential — mints a fenced sandbox-live account + API key (inbox
    /// #1 pre-created; claim_url for the human sponsor in the response).
    /// Associated function because it runs before any key exists; the
    /// placeholder key satisfies the config only and the response's
    /// `api_key` is the credential to build the real client with.
    pub async fn provision(base_url: Option<&str>, name: Option<&str>) -> Result<Value> {
        let mut cfg = ArrivaMailConfig::new().api_key("ak_live_provision_placeholder");
        if let Some(u) = base_url {
            cfg = cfg.base_url(u);
        }
        let client = ArrivaMail::new(cfg)?;
        let body = match name {
            Some(n) => json!({ "name": n }),
            None => json!({}),
        };
        client.post("/v1/sandbox/provision", body, None).await
    }

    /// Resume a job: "waiting" is nudged with one check; "timeout" is
    /// re-run as a fresh job on the same inbox with the same matchers
    /// (timeouts are never charged); completed/refused are terminal and
    /// returned as-is.
    pub async fn resume_verification_job(
        &self,
        job_id: &str,
        timeout_s: Option<u64>,
    ) -> Result<Value> {
        let job = self.get_job(job_id).await?;
        match job.get("status").and_then(|s| s.as_str()) {
            Some("waiting") => self.check_verification_job(job_id, json!({})).await,
            Some("timeout") => {
                let mut body = json!({
                    "inbox_id": job.get("inbox_id").cloned().unwrap_or(Value::Null),
                    "timeout_s": timeout_s.unwrap_or(300),
                });
                for k in ["from_contains", "subject_contains"] {
                    if let Some(v) = job.get(k) {
                        if !v.is_null() {
                            body[k] = v.clone();
                        }
                    }
                }
                self.verification_job(body, None).await
            }
            _ => Ok(job),
        }
    }

    /// `POST /v1/account/claim` (operator keys; a self-provisioned
    /// sandbox key can never claim itself — see claim_start/claim_confirm).
    pub async fn claim_account(&self) -> Result<Value> {
        self.post("/v1/account/claim", json!({}), None).await
    }

    /// `POST /v1/claim/{token}/start` — sponsor email → emailed 6-digit code.
    pub async fn claim_start(
        &self,
        token: &str,
        email: &str,
        account_name: Option<&str>,
    ) -> Result<Value> {
        let mut body = json!({ "email": email });
        if let Some(n) = account_name {
            body["account_name"] = json!(n);
        }
        self.post(&format!("/v1/claim/{}/start", enc(token)), body, None)
            .await
    }

    /// `POST /v1/claim/{token}/confirm` — code → claimed + sponsor session.
    pub async fn claim_confirm(&self, token: &str, code: &str) -> Result<Value> {
        self.post(
            &format!("/v1/claim/{}/confirm", enc(token)),
            json!({ "code": code }),
            None,
        )
        .await
    }

    /// `POST /v1/claim/signin` — magic-link re-entry (enumeration-safe).
    pub async fn claim_signin(&self, email: &str) -> Result<Value> {
        self.post("/v1/claim/signin", json!({ "email": email }), None)
            .await
    }

    /// `POST /v1/claim/signin/confirm` — code → sponsor session.
    pub async fn claim_signin_confirm(&self, email: &str, code: &str) -> Result<Value> {
        self.post(
            "/v1/claim/signin/confirm",
            json!({ "email": email, "code": code }),
            None,
        )
        .await
    }

    /// `GET /v1/claim/session` — call on a client whose key IS the
    /// sponsor session token.
    pub async fn claim_session(&self) -> Result<Value> {
        self.get("/v1/claim/session").await
    }

    /// `GET /v1/claim/domains` (session-keyed client, see claim_session).
    pub async fn claim_domains(&self) -> Result<Value> {
        self.get("/v1/claim/domains").await
    }

    /// `POST /v1/claim/domains` (session-keyed client, see claim_session).
    pub async fn claim_add_domain(&self, domain: &str) -> Result<Value> {
        self.post("/v1/claim/domains", json!({ "domain": domain }), None)
            .await
    }

    /// `POST /v1/claim/domains/{id}/verify` (session-keyed client).
    pub async fn claim_verify_domain(&self, domain_id: &str) -> Result<Value> {
        self.post(
            &format!("/v1/claim/domains/{}/verify", enc(domain_id)),
            json!({}),
            None,
        )
        .await
    }

    /// `POST /v1/webhooks` — the signing secret is returned exactly once.
    pub async fn create_webhook(
        &self,
        body: Value,
        idempotency_key: Option<&str>,
    ) -> Result<Value> {
        self.post("/v1/webhooks", body, idempotency_key).await
    }

    /// `GET /v1/webhooks`
    pub async fn list_webhooks(&self) -> Result<Value> {
        self.get("/v1/webhooks").await
    }

    /// `DELETE /v1/webhooks/{id}`
    pub async fn delete_webhook(&self, id: &str) -> Result<Value> {
        self.request("DELETE", &format!("/v1/webhooks/{}", enc(id)), None)
            .await
    }

    /// `POST /v1/webhooks/{id}/rotate-secret` (new secret returned once).
    pub async fn rotate_webhook_secret(&self, id: &str) -> Result<Value> {
        self.post(
            &format!("/v1/webhooks/{}/rotate-secret", enc(id)),
            json!({}),
            None,
        )
        .await
    }

    /// `POST /v1/webhooks/{id}/enable`
    pub async fn enable_webhook(&self, id: &str) -> Result<Value> {
        self.post(&format!("/v1/webhooks/{}/enable", enc(id)), json!({}), None)
            .await
    }

    /// `POST /v1/webhooks/{id}/replay`
    pub async fn replay_webhook(&self, id: &str, body: Value) -> Result<Value> {
        self.post(&format!("/v1/webhooks/{}/replay", enc(id)), body, None)
            .await
    }

    /// `POST /v1/webhooks/process` — drain pending deliveries now.
    pub async fn process_webhooks(&self) -> Result<Value> {
        self.post("/v1/webhooks/process", json!({}), None).await
    }

    /// `GET /v1/webhooks/dead-letter` — exhausted deliveries (the DLQ).
    pub async fn list_dead_letter(&self) -> Result<Value> {
        self.get("/v1/webhooks/dead-letter").await
    }

    /// `POST /v1/webhooks/dead-letter/{id}/replay` — replay ONE delivery.
    pub async fn replay_dead_letter(&self, delivery_id: &str) -> Result<Value> {
        self.post(
            &format!("/v1/webhooks/dead-letter/{}/replay", enc(delivery_id)),
            json!({}),
            None,
        )
        .await
    }

    /// `POST /v1/migrations` — migration from an EXPORT payload (dry-run
    /// by default; commit with `dry_run: false`).
    pub async fn migrate(&self, body: Value, idempotency_key: Option<&str>) -> Result<Value> {
        self.post("/v1/migrations", body, idempotency_key).await
    }

    /// `GET /v1/compare/cost` — pre-signup cost simulator (public).
    pub async fn compare_cost(
        &self,
        inboxes: u64,
        sends_per_month: u64,
        receives_per_month: u64,
        verification_jobs_per_month: u64,
    ) -> Result<Value> {
        self.get(&format!(
            "/v1/compare/cost?inboxes={inboxes}&sends_per_month={sends_per_month}&receives_per_month={receives_per_month}&verification_jobs_per_month={verification_jobs_per_month}"
        )).await
    }

    /// `GET /v1/usage/sponsor-report` — the sponsor artefact.
    pub async fn sponsor_report(&self) -> Result<Value> {
        self.get("/v1/usage/sponsor-report").await
    }
}

// ---------------------------------------------------------------------------
// Encoding helpers (no extra dependency for a thin client)
// ---------------------------------------------------------------------------

/// Percent-encode a single path segment (RFC 3986 unreserved set passes through).
fn enc(segment: &str) -> String {
    let mut out = String::with_capacity(segment.len());
    for b in segment.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// Percent-encode a query value (form-style: space as `+` is avoided; `%20`).
fn enc_query(value: &str) -> String {
    enc(value)
}

fn qs(params: &[(String, String)]) -> String {
    if params.is_empty() {
        return String::new();
    }
    let parts: Vec<String> = params
        .iter()
        .map(|(k, v)| format!("{}={}", enc_query(k), enc_query(v)))
        .collect();
    format!("?{}", parts.join("&"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_key_is_typed() {
        std::env::remove_var("ARRIVAMAIL_API_KEY");
        let err = ArrivaMail::new(ArrivaMailConfig::new()).unwrap_err();
        assert_eq!(err.code, "missing_api_key");
        assert!(err.next_action.is_some());
    }

    #[test]
    fn base_url_trailing_slash_is_stripped() {
        let wm = ArrivaMail::new(
            ArrivaMailConfig::new()
                .api_key("ak_test_x")
                .base_url("http://127.0.0.1:8799/"),
        )
        .unwrap();
        assert_eq!(wm.base_url(), "http://127.0.0.1:8799");
    }

    #[test]
    fn error_body_parsing() {
        let body = json!({"error": {
            "code": "not_found", "message": "nope", "next_action": "create it",
            "request_id": "req_1", "details": {"id": "x"}
        }});
        let err = ArrivaMailError::from_error_body(404, "GET", "/v1/me", &body);
        assert_eq!(err.status, 404);
        assert_eq!(err.code, "not_found");
        assert_eq!(err.request_id.as_deref(), Some("req_1"));
        assert_eq!(err.details, Some(json!({"id": "x"})));
    }

    #[test]
    fn encoding() {
        assert_eq!(enc("a/b c"), "a%2Fb%20c");
        assert_eq!(qs(&[("for".into(), "code".into())]), "?for=code");
    }
}
