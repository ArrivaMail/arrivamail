<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail for Better Auth

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

Drop-in mail handlers for [Better Auth](https://www.better-auth.com):
`sendVerificationEmail` and `sendResetPassword`, delivered through
ArrivaMail (`POST /v1/messages/send`) via the
[`arrivamail`](../node/) Node client.

> **Code status — compile-verified + handler smoke run;
> reviewed-not-run against a live Better Auth app.** The package
> compiles clean under `tsc` (strict), and on 2026-12-18 its two
> handlers were executed against the shipped Node client with a
> stubbed fetch: both produced the correct
> `POST /v1/messages/send` body (recipient, sender, subject, the
> action URL in the text) and returned the send result. Better Auth
> itself is **not installed on the build box**, so the handlers were
> not run inside a real Better Auth app; their argument shapes are
> Better Auth 1.x's documented callback shapes
> (`{ user, url, token }`), declared structurally in `src/index.ts`
> so they drop into the config without a cast. `better-auth` is an
> optional peer dependency — this package never imports it.

## Install

```bash
npm install arrivamail-better-auth arrivamail
```

(The packages publish at launch; pre-launch, install the arrivamail
repo's `sdk/better-auth/` and `sdk/node/` by path.)

## Use

```ts
import { betterAuth } from "better-auth";
import { arrivamailAuthEmail } from "arrivamail-better-auth";

const email = arrivamailAuthEmail({
  // a verified domain address, or one of your inbox addresses
  from: "auth@example.com",
  // apiKey omitted → ARRIVAMAIL_API_KEY
});

export const auth = betterAuth({
  emailAndPassword: {
    enabled: true,
    sendResetPassword: email.sendResetPassword,
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: email.sendVerificationEmail,
  },
});
```

That's the whole wiring: when Better Auth needs to mail a
verification or reset link, it calls the handler, and the handler
sends through ArrivaMail. Send results are the client's
`SendResult`; a first send to a new real recipient can come back
`pending_approval` (your sponsor approves — see the base client's
guardrail docs), and API refusals throw the client's typed
`ArrivaMailError` with `code` / `nextAction`, which Better Auth
surfaces as a failed send rather than a silent drop.

## Options

| Option                | Meaning                                                                 |
|-----------------------|-------------------------------------------------------------------------|
| `from`                | Sender address (verified domain or inbox address). One of `from` / `fromInboxId` is required |
| `fromInboxId`         | Sender as an ArrivaMail inbox id (wins over `from`)                     |
| `apiKey` / `baseUrl`  | Client config; omit to use `ARRIVAMAIL_API_KEY` / `ARRIVAMAIL_BASE_URL` |
| `client`              | Bring your own configured `ArrivaMail` client                           |
| `verificationSubject` / `resetSubject` | Subject lines (defaults: "Verify your email" / "Reset your password") |
| `verificationText` / `resetText`       | Full plain-text body builders — localise or brand freely          |
| `sendOptions`         | Extra `SendOptions` merged into every send (tags, labels, html…)        |

The returned object also exposes `sendAuthEmail({ to, subject,
text, html? })` — the primitive both handlers call — and `client`,
the full ArrivaMail client (inboxes, `waitForCode`, verification
jobs), for everything beyond auth mail.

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
