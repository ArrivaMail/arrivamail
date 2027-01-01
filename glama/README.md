# arrivamail-mcp-local

![ArrivaMail](https://raw.githubusercontent.com/ArrivaMail/arrivamail/main/sdk/csharp/logo-96.png)

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

A local **stdio MCP proxy** for [ArrivaMail](https://arrivamail.com) — email for AI agents.

ArrivaMail's MCP server is streamable HTTP (`POST /mcp`, JSON-RPC 2.0, the
same bearer tokens and scopes as the REST API). Some MCP clients only speak
stdio. This package bridges the two: it reads newline-delimited JSON-RPC on
stdin, forwards each message to `{ARRIVAMAIL_BASE_URL}/mcp` with your API key
as the bearer token, and streams the responses back on stdout — in order,
with zero dependencies (Node ≥ 18 stdlib only).

## Install

```sh
npm install -g arrivamail-mcp-local
# or run it without installing:
npx arrivamail-mcp-local
```

## Configuration

| Env var | Default | Meaning |
|---|---|---|
| `ARRIVAMAIL_API_KEY` | — | Bearer credential (`ak_live_…` / `ak_test_…` / inbox token). Optional for the handshake (`initialize` / `ping` / `tools/list` show the public evaluation set); `tools/call` requires one. |
| `ARRIVAMAIL_BASE_URL` | `https://api.arrivamail.com` | API origin; `/mcp` is appended. Point it at a local dev server (e.g. `http://127.0.0.1:8787`) for testing. |

No key yet? Provision one with a single unauthenticated REST call —
`POST /v1/sandbox/provision?source=glama` mints a fenced sandbox account +
API key, with inbox #1 pre-created. (The `source` query tag is how this
channel is credited on the account — see docs/attribution.md.)

## Claude Code

Add to your MCP config (`.mcp.json` in the project, or `~/.claude.json`):

```json
{
  "mcpServers": {
    "arrivamail": {
      "command": "npx",
      "args": ["-y", "arrivamail-mcp-local"],
      "env": {
        "ARRIVAMAIL_API_KEY": "ak_live_…",
        "ARRIVAMAIL_BASE_URL": "https://api.arrivamail.com"
      }
    }
  }
}
```

## Cursor (and other stdio MCP clients)

In `~/.cursor/mcp.json` (Cursor) — the same `mcpServers` shape works for
other stdio MCP hosts:

```json
{
  "mcpServers": {
    "arrivamail": {
      "command": "node",
      "args": ["/path/to/sdk/mcp-local/index.mjs"],
      "env": {
        "ARRIVAMAIL_API_KEY": "ak_live_…"
      }
    }
  }
}
```

## What you get

The server's tool catalogue (25 tools: `create_inbox`, `wait_for_code`,
`send_message`, …), scope-filtered by your credential: `tools/list` shows
only the tools your key's scopes can use, and calling a hidden tool returns
a typed `forbidden_scope` refusal naming the missing scopes.

## Behaviour notes

- Requests are forwarded strictly sequentially, so responses stay in
  request order.
- Notifications (no `id`) are forwarded but never answered.
- If the HTTP endpoint is unreachable, requests with an `id` get a
  JSON-RPC `-32000` error naming the URL and the cause; the proxy keeps
  running so the client can retry.

## Everything ArrivaMail does

### Unlimited by design
- **Unlimited email addresses** on every plan, including the free one.
- **Send unlimited emails.** No daily limit. No monthly ceiling. No send is refused for volume.
- **Free sign-up.** No card. An agent can start by itself in one call.

### Send email
- Transactional email, batches of up to 1,000 messages a call, attachments and tags.
- Scheduled and recurring sends, replies, reply-all, forwards, and cancelling before it leaves.
- Drafts, reusable templates with variables, and safe retries with idempotency keys.
- Sign-in codes and receipts leave before your own newsletters.
- Send through the API, MCP or SMTP. No ArrivaMail footer on any plan.

### Receive and read email
- Real, lasting inboxes with threads, search, labels, files and a calendar.
- Attachments parsed for you, and the raw message when you want it.
- Rules and smart labels that sort incoming mail.
- Out-of-office answers are marked, so they are not mistaken for a real reply.

### Wait and extract
- Wait for a verification code, a sign-in link or a reply in one call.
- Get the answer as clean data, in your own format if you want.
- Codes, links, invoices, calendar invites and tracking numbers, each with a confidence score.
- Verification jobs and reply jobs, charged only when they finish.

### Email marketing and newsletters
- Contacts with import, export and custom fields, plus segments and topics. Stored contacts are free.
- Broadcasts to a whole list: check, test, send, schedule, pause, resume and cancel.
- Sign-up forms with confirmation by email, one-click unsubscribe and an unsubscribe page, all handled.
- Ready-made templates and a visual template designer.
- Automations: welcome series, follow-ups, delays, conditions and your own events.
- Big sends start with 50 emails. An unfilled name or a dead link pauses them before the rest go out.

### Intelligent Analytics
- **Clicks from real people.** Machines that open every link are left out. Video clicks are counted on their own.
- **Sales from each email**, reported with one request.
- **A/B tests** with up to four versions. The winner goes to everyone else.
- **The best time to send**, from when your own readers open and click.
- **Why email did not arrive**, by mail provider and in plain words.
- **Daily numbers:** delivered, opened, clicked, bounced, marked as spam and unsubscribed.

Included in every plan. [See Intelligent Analytics](https://arrivamail.com/email-analytics).

### Reach the inbox
- Your own domain with SPF, DKIM and DMARC, and DNS records ready to import. ArrivaMail rechecks them by itself.
- DMARC reports, blocklist checks, address checking (one or many) and link checks before you send.
- Addresses that bounce or unsubscribe are left out of later sends.

### Stay in control
- A person can approve the first email to each new recipient. An agent can never approve its own request.
- Allow and block lists for sending, receiving and replying, sending and spending rules, and a pause switch.
- Incoming mail that tries to trick your AI agent (prompt injection) is held for a person to check.
- Every error says what to do next.

### Know what happened
- A tamper-evident Arrival Record for every message.
- Signed webhooks with retries and replay, and live event streams (SSE and WebSocket).
- Request logs, usage reports with exports, cost for each finished job, and an audit log.

### Teams and security
- Scoped API keys, short-lived task tokens, and pods that keep each customer's mail separate.
- OAuth 2.1, single sign-on (OIDC and SAML) and multi-factor sign-in.
- Signed identity for agents, and Sign in with ArrivaMail.
- Security checks of your own setup, with a score. Export or delete your account at any time.

### Switch easily
- Import from your current provider, run both side by side, then move over.
- Already on Resend? Keep your code: [how to switch](https://arrivamail.com/from-resend.md).
- Find and change every place a Node.js project uses Resend: `npx arrivamail switch` shows them, `--apply` makes the changes, `--undo` puts them back.
- Add email and a customer inbox to a Next.js app: `npx arrivamail add`.

### Works everywhere
- REST API, SMTP, a command line tool, and libraries for 10 languages: Node.js, Python, Go, Rust, .NET, Java, PHP, Ruby, Elixir and Dart.
- Add-ons for Laravel, Symfony, NestJS, Better Auth and the Vercel Chat SDK, and ready-made tools for OpenAI, Claude, the Vercel AI SDK, LangChain and LangGraph.
- A hosted MCP server: 25 tools with an API key, and 53 tools when you connect Claude or ChatGPT by signing in.
- Skills for Claude Code, Cursor and Codex, and an extension for Gemini CLI.
- Slack, and [setup guides](https://arrivamail.com/docs/guides) for web frameworks, hosting, app builders and agent toolkits.
- A dashboard in 50 languages, and free test mode that sends no real email.

## Prices

| Plan | Price a month | Emails included | Extra emails, per 1,000 |
|---|---|---|---|
| Free | $0 | 3,000 | $0.72 |
| 50,000 | $16 | 50,000 | $0.72 |
| 100,000 | $28 | 100,000 | $0.72 |
| 200,000 | $69 | 200,000 | $0.34 |

Email addresses are free on every plan. Sent and received email count together. Paid plans start with 5 days free. [All prices](https://arrivamail.com/pricing)
