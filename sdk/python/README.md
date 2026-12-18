# arrivamail — Python client

Standard-library only (`urllib`); no pip install, no dependencies. Copy
`arrivamail.py` into your project (or put this directory on `PYTHONPATH`).
Requires Python 3.9+.

## Golden path (agent, no human, no pre-existing key)

```python
import os, sys
sys.path.insert(0, "sdk/python")
from arrivamail import ArrivaMail, ArrivaMailError

# Step 0 — provision: NO credential needed. Mints a fenced sandbox-live
# account + API key, with inbox #1 pre-created and a claim_url for your
# human sponsor in the response.
prov = ArrivaMail.provision()                    # honours ARRIVAMAIL_BASE_URL
os.environ["ARRIVAMAIL_API_KEY"] = prov["api_key"]
inbox = prov["inbox"]                            # address is live now

wm = ArrivaMail()                                # key/base_url from env
job = wm.verification_job(inbox_id=inbox["id"], timeout_s=300)
print(job["status"], (job.get("result") or {}).get("code"))  # $0.01 only on completion

report = wm.sponsor_report()                     # the artefact for your sponsor
print(report["totals"], report["roi_summary"])
```

Env config: `ARRIVAMAIL_API_KEY` (ak_live_… / ak_test_… key, or an inbox
token) and `ARRIVAMAIL_BASE_URL` (default `https://api.arrivamail.com`)
are both honoured by the constructor and by `provision()`.

## Manual inbox flow

```python
inbox = wm.create_inbox()                        # 1 call — address is live now
print(inbox["address"])                          # use it in a signup
result = wm.wait_for(inbox["id"], for_="code")   # blocks ≤60s by default
print(result["code"])                            # e.g. "042069" in test mode
```

## Methods

Golden path: `provision` (classmethod), `provision_sandbox`,
`verification_job` / `create_verification_job`, `check_verification_job`,
`get_job`, `list_jobs`, `resume_verification_job`, `sponsor_report`,
`usage`, `usage_jobs`, `usage_summary`, `me`.

Inboxes & messages: `create_inbox`, `list_inboxes`, `get_inbox`,
`delete_inbox`, `update_inbox`, `create_inboxes_batch`,
`rotate_inbox_token`, `label_inbox`, `set_approval_policy`,
`list_messages`, `get_message`, `get_message_record`, `mark_read`,
`delete_message`, `forward`, `re_extract`, `wait_for`, `wait_for_code`,
`wait_for_link`, `wait_for_message`, `send`, `reply`, `batch_send`,
`get_batch`, `schedule`, `list_scheduled`, `cancel_scheduled`,
`get_thread`, `list_threads`, `list_inbox_threads`, `get_thread_state`,
`mark_thread_read`, `search`.

Sandbox: `simulate` — the documented test-arrival path. Test credentials
(ak_test_… / itok_test_…) can call it, and so can a sandbox account's own
key (including the key minted by `provision()`) on inboxes that account
owns — no test key and no claim needed. Claimed/operator accounts get
`404 sandbox_only`. See the docstring on `simulate` in arrivamail.py.

Claim (human sponsor surface): `claim_start`, `claim_confirm`,
`claim_signin`, `claim_signin_confirm`, `claim_session`, `claim_domains`,
`claim_add_domain`, `claim_verify_domain`, `claim_account`.

Everything else (labels, rules, drafts, pods, approvals, contacts,
templates, webhooks, api keys, allowlist/suppressions, guardrails,
migrations, cost comparison): see the method docstrings in
`arrivamail.py`, plus `request(method, path, ...)` — a raw escape hatch
covering every REST route.

## Behaviour worth knowing before you rely on it

- **First sends to new real recipients are approval-held.** On an
  account in the default approval guardrail mode, `send` may return
  `{"status": "pending_approval", "approval_id": ...}` and not deliver.
  Approving is a human/operator act — an agent key can never approve its
  own sends, and allowlist changes need the same scope (agents may only
  *propose*: `add_allowlist(pattern=..., propose=True)`). Sends to
  simulation recipients (`@sim.arrivamail.test`) never park.
- **`send`'s `to`** accepts one address string or a list of 1–10.
- **Errors** raise `ArrivaMailError` with `.code`, `.message`,
  `.next_action`, `.status` and `.request_id` from the API's typed error
  shape. Read `.next_action` — it almost always names the remedy.
- **A wait/job timeout is a result** (`{"status": "timeout", ...}`),
  not an exception, and is never charged.
