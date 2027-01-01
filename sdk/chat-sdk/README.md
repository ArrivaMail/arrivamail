<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail adapter for the Vercel Chat SDK

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

An adapter for the Chat SDK (`chat` package) that treats email as a
chat platform, mapped honestly:

| Chat SDK concept | ArrivaMail |
|---|---|
| channel | an inbox |
| thread | a mail thread |
| inbound message | received mail (author = sender) |
| `thread.post()` | an email reply in the thread (threading set server-side) |
| `openDM(address)` | a not-yet-started thread to that address |
| typing indicator | no-op (email has none) |
| reactions / edit / delete | `NotImplementedError` — email has none of these, and the adapter says so instead of pretending |

The rival row this answers (Resend's `@resend/chat-sdk-adapter`)
adapts a *send-only* API: outbound mail wearing a chat interface.
This adapter is receive-first like the product: inbound mail arrives
through ArrivaMail webhooks and is dispatched into Chat handlers;
replies go out as real threaded email.

## Use

```ts
import { Chat } from "chat";
import { createArrivaMailAdapter } from "arrivamail-chat-sdk";

const chat = new Chat({
  userName: "arrivamail",
  adapters: {
    arrivamail: createArrivaMailAdapter({
      apiKey: process.env.ARRIVAMAIL_API_KEY,
      inboxId: "inb_…",                       // the inbox this bot speaks from
      webhookSecret: process.env.ARRIVAMAIL_WEBHOOK_SECRET,
    }),
  },
});

chat.onNewMention(async (thread, message) => {
  await thread.post(`Got it — your code was ${message.text}`);
});

// Route: POST /api/webhooks/arrivamail -> adapter.handleWebhook(request)
```

Register the webhook URL as an ArrivaMail endpoint
(`POST /v1/webhooks`, event `message.received`) and pass its secret:
when `webhookSecret` is set, the adapter verifies the
`webhook-signature` header (`v1,base64(HMAC-SHA256(secret,
id.timestamp.body))`) and returns 401 on mismatch. Without a secret
it accepts unsigned deliveries — the operator's explicit choice,
stated here rather than hidden.

## Semantics worth knowing

- **First post to a DM thread** sends a fresh email: the first line
  of the posted text becomes the subject, the remainder the body (a
  single-line post is both). The returned thread id is the real mail
  thread the send created.
- **Replies** go to the thread's latest message via the API's reply
  endpoint; if a thread somehow has no message, `postMessage` throws
  a descriptive error rather than inventing a recipient.
- **History** is fetched from the API (`fetchMessages` paginates by
  message-id cursor, chronological within a page, both directions);
  `persistThreadHistory` is false — email history lives server-side.
- **Attachments** on inbound mail surface as file attachments with
  name, MIME type and size (bytes are fetched via the API, not
  embedded in the chat message).

## Verification status

Verified 2026-12-17 on this box: `tsc --noEmit` clean against the
real `chat` package (v4.49.0, installed from npm) — the adapter is
checked against the SDK's own `Adapter` interface, not a paraphrase —
plus a runtime smoke (no network): thread-id encode/decode round
trips, channel derivation, `parseMessage` over a fixture ArrivaMail
message, `postableToText` over string/markdown/AST postables, and a
signed-webhook dispatch into a stub Chat instance (valid signature
dispatched; tampered signature returned 401).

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
