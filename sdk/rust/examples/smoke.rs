//! Smoke test — golden path against a locally booted ArrivaMail app.
//!
//! Boot the app first (FAKE transport — results are labelled as such):
//!
//! ```bash
//! cd <server-repo>/app
//! BOOTSTRAP_SECRET=<any-secret> PORT=8799 ARRIVAMAIL_TRANSPORT=fake npx tsx src/server.ts
//! ```
//!
//! Then:
//!
//! ```bash
//! ARRIVAMAIL_API_KEY=<that secret> ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799 \
//!   cargo run --example smoke
//! ```
//!
//! Env-gated: with no `ARRIVAMAIL_API_KEY` set it prints a skip line and
//! exits 0. With a test/bootstrap key it runs createInbox →
//! simulate("code") → waitForCode and expects the deterministic `042069`.

use arrivamail::{ArrivaMail, WaitFor, WaitOptions};
use serde_json::json;

#[tokio::main]
async fn main() {
    if std::env::var("ARRIVAMAIL_API_KEY").is_err() {
        println!("SMOKE SKIPPED: ARRIVAMAIL_API_KEY not set (env-gated).");
        return;
    }
    println!("transport: FAKE (local app, ARRIVAMAIL_TRANSPORT=fake) — not a live send/receive");

    let boot = ArrivaMail::from_env().expect("client config");

    // Sandbox endpoints require a test key (ak_test_…): if the configured
    // key can mint one (e.g. it is the bootstrap secret), mint and use it.
    let wm = match boot.create_api_key(json!({ "mode": "test" }), None).await {
        Ok(minted) => {
            let key = minted["api_key"]
                .as_str()
                .expect("minted api_key")
                .to_string();
            println!("minted test key: {}…", &key[..12]);
            ArrivaMail::new(
                arrivamail::ArrivaMailConfig::new()
                    .api_key(key)
                    .base_url(boot.base_url().to_string()),
            )
            .expect("test-key client")
        }
        Err(_) => boot,
    };

    let inbox = wm
        .create_inbox(json!({}), None)
        .await
        .expect("create_inbox");
    let inbox_id = inbox["id"].as_str().expect("inbox id").to_string();
    println!("inbox: id={inbox_id} address={}", inbox["address"]);

    wm.simulate(&inbox_id, json!({ "scenario": "code" }))
        .await
        .expect("simulate");

    let result = wm
        .wait_for_code(&inbox_id, WaitOptions::new(WaitFor::Code).timeout_secs(30))
        .await
        .expect("wait_for_code");
    println!("wait result: {result}");
    assert_eq!(result["status"], "matched", "expected a match");
    assert_eq!(result["code"], "042069", "deterministic simulated code");
    println!("SMOKE PASS (FAKE transport): golden path code = 042069");
}
