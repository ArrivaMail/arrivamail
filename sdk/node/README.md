# arrivamail (Node)

Dependency-free Node >= 18 client for ArrivaMail — receive-first email for AI agents.

## Install / use

```js
import { ArrivaMail, ArrivaMailError } from "arrivamail";
// or, from a local pack: import { ArrivaMail } from "./arrivamail.mjs";
```

Configuration: `new ArrivaMail({ apiKey, baseUrl })`, or zero-config from the
environment — `ARRIVAMAIL_API_KEY` and `ARRIVAMAIL_BASE_URL` are read when the
arguments are omitted.

## Golden path

```js
// 1. Provision — NO credential, NO human. Inbox #1 is pre-created.
const prov = await ArrivaMail.provision();
const am = new ArrivaMail({ apiKey: prov.api_key });

// 2. Verification job — completes when a matching inbound mail exists.
//    Rehearsing? am.simulate(prov.inbox.id, { scenario: "code" }) delivers
//    fixture mail to your own sandbox inbox (code 042069) — the sandbox
//    key can call it directly; no test key, no claim.
const job = await am.verificationJob({ inbox_id: prov.inbox.id, timeout_s: 300 });
console.log(job.status, job.result?.code); // $0.01 only on completion; timeouts free

// 3. Claim (human sponsor) — the sandbox key can NEVER claim itself.
//    Hand prov.claim_url to the sponsor, or programmatically:
//    am.claimStart(token, { email }) -> 6-digit code emailed to an
//    EXTERNAL sponsor address -> am.claimConfirm(token, { code })
//    -> { claimed, sponsor_session, ... }
//    Claiming upgrades the tier and adds webhooks:manage + keys:manage
//    to the EXISTING api key.
```

## Ordering constraints (learned the hard way)

- `simulate()` works with a test key (ak_test_…) **or** a sandbox
  account's own key on its own inboxes. A *claimed* account's live key
  gets 404 `sandbox_only` — rehearse claimed accounts with a test key.
- Test keys are minted with `createApiKey({ mode: "test", scopes: [...] })`,
  which requires **keys:manage — claim-gated** for self-provisioned
  accounts (the claim grants it to the existing key; operators always hold it).
- `createWebhook()` requires **webhooks:manage — claim-gated** — and a public
  https URL; loopback/localhost URLs are refused (400 `webhook_url_invalid`).
  There is deliberately no local-development delivery path; use
  `testWebhook()` on a test key for delivery rehearsals.
- `testWebhook()` only accepts a **test key that itself carries
  webhooks:manage** — mint it with `scopes: ["webhooks:manage", ...]`.
- First sends to new **real** recipients park as `pending_approval` under
  the default guardrail (a human approves; approval remembers the
  recipient). Sends to simulation recipients never park. The provision
  response discloses this up front (`first_send_approval`).

## Errors

Every failure throws `ArrivaMailError` with `{ status, code, message,
nextAction, requestId }` mirroring the server's typed error shape.
