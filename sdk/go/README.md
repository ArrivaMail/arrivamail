<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail for Go

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

Email for AI agents and the businesses that run them. Your agent gets its own address in one call, receives mail, picks out the verification code, and sends and replies.

## Install

```bash
go get github.com/arrivamail/arrivamail/sdk/go
```

Go 1.23 or newer. Standard library only. Safe for concurrent use.

## Quick start

```go
client, err := arrivamail.NewClient("", "") // reads ARRIVAMAIL_API_KEY
if err != nil { log.Fatal(err) }

inbox, err := client.CreateInbox(ctx, nil)
if err != nil { log.Fatal(err) }
// Use inbox.Address to sign up somewhere, then:
result, err := client.WaitForCode(ctx, inbox.ID, nil)
if err != nil { log.Fatal(err) }
fmt.Println(result.Code)
```

A code that arrives before you start waiting is still found, and the same code is never returned twice.

## Give your agent email

Any agent that speaks MCP can use ArrivaMail without a library: connect it to `https://api.arrivamail.com/mcp`. Agents can read `https://arrivamail.com/llms.txt` to learn the whole service.

## Settings

| Setting | Environment variable | Default |
|---|---|---|
| API key | `ARRIVAMAIL_API_KEY` | none |
| Base URL | `ARRIVAMAIL_BASE_URL` | `https://api.arrivamail.com` |

## Safe by default

- Your key is only ever sent over https, and never follows a redirect to another host.
- Every request has a time limit.
- Errors carry a `code` and a next step your agent can act on.
- A timed-out wait is a normal result, not an error.
- New accounts deliver up to one email a second for their first seven days, and a person approves the first email to each new recipient unless you change that setting.

## Prices

Free: 3,000 emails a month. 50,000 for $16, 100,000 for $28, 200,000 for $69. Email addresses are free on every plan. [All prices](https://arrivamail.com/pricing)

[Website](https://arrivamail.com) · [Docs](https://arrivamail.com/docs) · [Full API](https://api.arrivamail.com/openapi.json) · support@arrivamail.com

MIT license.
