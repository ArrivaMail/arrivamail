# ArrivaMail PHP SDK

Thin, idiomatic PHP 8.1+ client for the ArrivaMail agent-first email API.
No Composer dependencies — ext-curl only. Bodies and results are plain
PHP arrays.

## Install

```bash
composer require arrivamail/arrivamail
```

## Configuration

```php
use ArrivaMail\Client;

// Reads ARRIVAMAIL_API_KEY (and optionally ARRIVAMAIL_BASE_URL) from the env:
$wm = new Client();

// …or pass config explicitly (constructor wins over the environment):
$wm = new Client(['apiKey' => 'ak_test_…', 'baseUrl' => 'http://127.0.0.1:8799']);
$wm = new Client('ak_test_…'); // bare key string also works
```

A missing key throws `ArrivaMail\ArrivaMailException` with code
`missing_api_key`. `baseUrl` defaults to `https://api.arrivamail.com`
(paths already include `/v1`).

## Golden path — 3 calls to a verified signup

```php
<?php
require 'vendor/autoload.php';

use ArrivaMail\Client;

$wm = new Client();                                  // ARRIVAMAIL_API_KEY from env

$inbox = $wm->createInbox();                         // 1 — address is live immediately
// 2 — use $inbox['address'] in the third-party signup (no SDK call)
$result = $wm->waitForCode($inbox['id'], ['timeout' => 120]); // 3 — block for the code

if ($result['status'] === 'matched') {
    echo $result['code'];                            // e.g. "042069"
} else {
    // A timeout is a result, not an exception — resume where it left off:
    $result = $wm->waitForCode($inbox['id'], ['since' => $result['cursor']]);
}
```

## Core methods

| Method | REST |
|---|---|
| `createAccount($opts, $idempotencyKey = null)` | `POST /v1/accounts` |
| `createApiKey` / `listApiKeys` / `deleteApiKey($id)` | `POST\|GET /v1/api-keys`, `DELETE /v1/api-keys/{id}` |
| `createInbox` / `listInboxes` / `getInbox($id)` / `deleteInbox($id)` | `POST\|GET /v1/inboxes`, `GET\|DELETE /v1/inboxes/{id}` |
| `listMessages($inboxId, $opts)` | `GET /v1/inboxes/{id}/messages` |
| `getMessage($id, $opts)` | `GET /v1/messages/{id}` |
| `send($opts, $idempotencyKey = null)` | `POST /v1/messages/send` (`fromInboxId` or `from`, `to`, `subject`, `text`/`html`) |
| `reply($messageId, $opts, $idempotencyKey = null)` | `POST /v1/messages/{id}/reply` |
| `waitFor($inboxId, $opts)` + `waitForCode` / `waitForLink` / `waitForMessage` | `GET /v1/inboxes/{id}/wait?for=…` |
| `simulate($inboxId, $opts)` (test keys only) | `POST /v1/sandbox/inboxes/{id}/simulate` |
| `verificationJob($opts, $idempotencyKey = null)` | `POST /v1/jobs/verification` |
| `checkVerificationJob($jobId, $opts)` | `POST /v1/jobs/verification/{id}/check` |
| `getJob($id)` / `listJobs($opts)` | `GET /v1/jobs/{id}`, `GET /v1/jobs` |
| `me()` | `GET /v1/me` |
| `usage()` / `usageSummary()` / `usageJobs()` | `GET /v1/me/usage`, `GET /v1/usage`, `GET /v1/usage/jobs` |
| `request($method, $path, $body = null, $idempotencyKey = null)` | any route (escape hatch) |

CamelCase options are mapped to the wire's snake_case where the other
SDKs do so (`fromInboxId` → `from_inbox_id`, `fromContains` →
`from_contains`, `replyAll` → `reply_all`, …); snake_case spellings pass
through untouched.

## Wait semantics

`waitFor` takes a **total** timeout in seconds (default 60). The server
holds each request at most 120 s, so the client loops — hold =
min(120, remaining), advancing with the returned `cursor` as `since` —
until matched or the deadline passes. A timeout is a **result** array,
never an exception: `['status' => 'timeout', 'waited_ms' => …, 'for' => …,
'cursor' => …]`, resumable via `since`.

## Idempotency

Send/create methods accept an idempotency key, sent as the
`Idempotency-Key` header (the server replays on the same body, returns
`409 idempotency_conflict` on a different body):

```php
$wm->send(['fromInboxId' => $inbox['id'], 'to' => 'a@b.c', 'subject' => 'hi', 'text' => '…'],
          idempotencyKey: 'signup-123-send');
// …or inside the options array: ['idempotencyKey' => '…', …]
```

## Errors

Every API or network failure throws `ArrivaMail\ArrivaMailException`, parsed
from `{ error: { code, message, next_action, request_id, details? } }`:

```php
use ArrivaMail\ArrivaMailException;

try {
    $wm->createInbox();
} catch (ArrivaMailException $e) {
    $e->status;      // HTTP status (0 for network failures)
    $e->errorCode;   // e.g. "rate_limited"; also readable as $e->code
    $e->getMessage();
    $e->nextAction;  // also $e->next_action
    $e->requestId;   // also $e->request_id
    $e->details;     // optional structured details
}
```

Network failures use code `network_error` with a `nextAction` telling
you to check the base URL / network and retry. Raw HTTP errors are
never thrown.

## Smoke test (local app, FAKE transport)

```bash
cd <server-repo>/app
BOOTSTRAP_SECRET=<any-secret> PORT=8799 ARRIVAMAIL_TRANSPORT=fake npx tsx src/server.ts

ARRIVAMAIL_API_KEY=<that secret> ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799 \
  php examples/smoke.php
```

The local transport is FAKE — the smoke result proves the client and the
API agree, not that real mail moved. With a test key the smoke runs
createInbox → simulate(inbox, "code") → waitForCode and expects the
deterministic code `042069`.
