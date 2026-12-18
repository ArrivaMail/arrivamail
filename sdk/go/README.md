# ArrivaMail Go SDK

Thin, idiomatic, **standard-library-only** Go client for
[ArrivaMail](../../README.md) — receive-first email for AI agents.
Module: `github.com/arrivamail/arrivamail-go`, package `arrivamail`.
Requires Go 1.23+.

Every method mirrors one REST route and takes a `context.Context`.
API failures are returned as `*arrivamail.Error` (alias `ArrivaMailError`)
carrying `Status`, `Code`, `Message`, `NextAction`, `RequestID` and
`Details`, parsed from the server's `{error:{…}}` body. A wait timeout
is a **result**, never an error.

## Install

```bash
go get github.com/arrivamail/arrivamail-go
```

## Configuration

| Setting  | `NewClient(apiKey, baseURL)` | Environment          | Default                       |
|----------|------------------------------|----------------------|-------------------------------|
| API key  | first argument               | `ARRIVAMAIL_API_KEY`   | — (required)                  |
| Base URL | second argument              | `ARRIVAMAIL_BASE_URL`  | `https://api.arrivamail.com` |

Empty arguments fall back to the environment. A missing key returns a
`*Error` with `Code == "missing_api_key"`.

## Golden path (≤3 calls)

```go
package main

import (
	"context"
	"fmt"
	"log"

	arrivamail "github.com/arrivamail/arrivamail-go"
)

func main() {
	ctx := context.Background()
	client, err := arrivamail.NewClient("", "") // or NewClient(os.Getenv("ARRIVAMAIL_API_KEY"), "")
	if err != nil {
		log.Fatal(err)
	}

	inbox, err := client.CreateInbox(ctx, nil) // call 1 — address is live immediately
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("signup address:", inbox.Address)

	// … use inbox.Address in a third-party signup (no SDK call) …

	result, err := client.WaitForCode(ctx, inbox.ID, nil) // call 2 — code, already extracted
	if err != nil {
		log.Fatal(err)
	}
	if result.Status == "timeout" { // a result, not an error — resume with Since: string(*result.Cursor)
		log.Fatal("no code yet; resume the wait")
	}
	fmt.Println("verification code:", result.Code)
}
```

## Core surface

`CreateAccount`, `CreateAPIKey` / `ListAPIKeys` / `DeleteAPIKey`,
`CreateInbox` / `ListInboxes` / `GetInbox` / `DeleteInbox`,
`ListMessages`, `GetMessage`, `Send`, `Reply`,
`WaitFor` (+ `WaitForCode` / `WaitForLink` / `WaitForMessage`),
`Simulate` (test keys only), `VerificationJob` /
`CheckVerificationJob` / `GetJob` / `ListJobs`,
`Me`, `Usage`, `UsageSummary`, `UsageJobs`, and `Request` — a generic
escape hatch covering every other route in `app/openapi.json`.

`WaitFor` takes a **total** timeout in seconds (default 60) and loops
over the server's ≤120s per-request hold, advancing with the returned
cursor. Send/create methods accept `arrivamail.WithIdempotencyKey(key)`,
sent as the `Idempotency-Key` header:

```go
_, err := client.Send(ctx, &arrivamail.SendRequest{
	FromInboxID: inbox.ID,
	To:          []string{"friend@example.com"},
	Subject:     "Hello",
	Text:        "Sent through the Go SDK.",
}, arrivamail.WithIdempotencyKey("signup-123-send"))
```

## Smoke test (local app, FAKE transport)

Boot the app locally (transport is **FAKE** — no real mail is sent or
received), then run the smoke command or the tagged test. Both mint an
`ak_test_…` key with the bootstrap secret (Simulate requires a test
key), simulate a code, and assert `WaitForCode` returns `042069`.

```bash
# terminal 1 — boot the app on a free port
cd <server-repo>/app
BOOTSTRAP_SECRET=<any-secret> PORT=8799 ARRIVAMAIL_TRANSPORT=fake npx tsx src/server.ts

# terminal 2 — run the smoke
cd sdk/go
export ARRIVAMAIL_API_KEY=<any-secret> ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799
go run ./cmd/smoke
# or: go test -tags smoke -run TestSmokeGoldenPath -v .
```

Expected output ends with:

```
SMOKE PASS: golden path returned code 042069 (transport: FAKE)
```
