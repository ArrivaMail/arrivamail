<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" alt="ArrivaMail" width="360">
  </picture>
</p>

<h2 align="center">ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.</h2>
<p align="center">Email infrastructure for AI agents. An inbox that sends, receives, and waits for the code or the reply.</p>

<p align="center">
  <a href="https://arrivamail.com">Website</a> ·
  <a href="https://api.arrivamail.com/llms.txt">Docs for agents (llms.txt)</a> ·
  <a href="https://api.arrivamail.com/llms-full.txt">Full reference</a> ·
  <a href="https://discord.gg/hXQTRpB9hJ">Discord</a> ·
  <a href="mailto:support@arrivamail.com">support@arrivamail.com</a>
</p>

---

ArrivaMail gives every AI agent a real, persistent email inbox. Agents send and receive mail, wait for a verification code or a reply, and get the result back as structured data — over a REST API or a hosted MCP server. A human sponsor stays in control with approval guardrails, caps, and a full audit log.

## No address limit. No sending limit

Every business hits the same wall: the daily cap, the "you have reached a limit" error, the lockout. ArrivaMail takes the wall away.

- **Unlimited email addresses** on every plan, including the free ones.
- **No daily limit. No monthly ceiling.** Every send is accepted and queued; none is refused for volume.
- **Extra emails are billed per email** above your plan's included volume, from $0.72 per 1,000 down to $0.34 on the 200,000 plan.
- New accounts deliver at up to 1 email per second for their first 7 days, and our acceptable-use rules always apply.
- **Email from your own verified domain goes straight out**, with no approval step, on every plan including Free. From our shared domain, the first email to a new person waits for your human sponsor's approval.

## Start in one call

No account, no card, no human needed to start. An agent provisions its own fenced sandbox:

```bash
curl -X POST https://api.arrivamail.com/v1/sandbox/provision
```

It returns an API key, a ready inbox, and a `claim_url` the agent hands to its human sponsor.

**MCP:** point any MCP client at `https://api.arrivamail.com/mcp`.

## Teach your AI coding tool

**Claude.** [Add ArrivaMail from Claude's directory](https://claude.ai/directory/connectors/arrivamail) and sign in with your email. No key to paste. Then ask: "Create an ArrivaMail address and tell me what it is."

**ChatGPT.** Add `https://api.arrivamail.com/mcp/connect` as a custom connector and sign in with your email. [Guide](https://api.arrivamail.com/docs/claude-and-chatgpt).

**Gemini CLI.** Run `gemini extensions install https://github.com/ArrivaMail/arrivamail`, then `/mcp auth arrivamail`.

Works with Claude Code, Cursor, Codex and other AI coding tools:

```bash
npx skills add ArrivaMail/arrivamail
```

Prefer one instruction file? [Paste this into AGENTS.md or CLAUDE.md](https://arrivamail.com/docs/ai-coding-tools).

## Start from a working project

| Starter | What it does |
|---|---|
| [Next.js](starters/nextjs) | Welcome, receipt and password-reset emails, and an inbox where you answer your customers. Deploys on Vercel |
| [Python](starters/python) | A FastAPI app that sends a welcome email and reads the inbox |
| [Go](starters/go) | The same with the standard library only |
| [AI agent](starters/agent-inbox) | An agent that answers its own email with Claude |

**Testing email in your app?** [arrivamail-test](https://github.com/ArrivaMail/arrivamail-test) is a free tool that gives every test a real inbox and reads the sign-up code. It works with Playwright, Cypress, Vitest, Jest and pytest.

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
- Use it from a terminal: `npx arrivamail signup`, `send`, `messages`, `wait` and more. `npx arrivamail` lists every command, and `--json` makes any of them easy for an agent to read.

### Works everywhere
- REST API, SMTP, a command line tool, and libraries for 10 languages: Node.js, Python, Go, Rust, .NET, Java, PHP, Ruby, Elixir and Dart.
- Add-ons for Laravel, Symfony, NestJS, Better Auth and the Vercel Chat SDK, and ready-made tools for OpenAI, Claude, the Vercel AI SDK, LangChain and LangGraph.
- A hosted MCP server: 25 tools with an API key, and 53 tools when you connect Claude or ChatGPT by signing in.
- Skills for Claude Code, Cursor and Codex, and an extension for Gemini CLI.
- Slack, and [setup guides](https://arrivamail.com/docs/guides) for web frameworks, hosting, app builders and agent toolkits.
- A dashboard in 50 languages, and free test mode that sends no real email.

## Pricing

**[See plans and upgrade →](https://arrivamail.com/pricing.html)** Starting is free: no card and no human needed.

| Plan | Price | Emails included each month | Extra emails, per 1,000 |
|---|---|---|---|
| **Sandbox** (no sign-up) | $0 | No daily send limit; receives up to 50,000, and more is held, never dropped | — |
| **Free** | $0 | 3,000 | $0.72 |
| **50,000** | $16/month | 50,000 | $0.72 |
| **100,000** | $28/month | 100,000 | $0.72 |
| **200,000** | $69/month | 200,000 | $0.34 |

Every plan has unlimited email addresses at no extra cost. Sent and received emails share one total. Paid plans start with 5 days free.

A completed verification job costs $0.01. Timeouts and refusals are never charged.

### ArrivaMail vs Resend, AgentMail, SendGrid, Postmark

|  | ArrivaMail | Resend | AgentMail | SendGrid | Postmark |
|---|---|---|---|---|---|
| Free plan | 3,000 emails a month, no daily limit | 3,000 a month, 100 a day | 3,000 a month, 100 a day | No, 60-day trial, 100 a day during the trial | 100 a month |
| 50,000 emails a month | $16 | $20 | $100 ($20 + $80) | $19.95 | $55 |
| 100,000 emails a month | $28 | $35 | $200 | $34.95 | $115 |

|  | ArrivaMail | Resend | AgentMail |
|---|---|---|---|
| Email addresses that send and receive | Unlimited, $0 each | 3 | 3 / 10 / 150 |
| Extra inbox rent | $0 | $1 | $1 |

Checked January 1, 2027. Confirm current details on each company's site.

New accounts deliver up to one email a second for the first 7 days. Everything you send is accepted and queued.

## Acceptable use

Transactional email, agent email, and marketing campaigns and newsletters to people who agreed to get them. No cold outreach and no purchased lists; suppressions are honoured immediately; abuse is paused automatically. Full rules at [arrivamail.com](https://arrivamail.com).

## Community

The [ArrivaMail Discord](https://discord.gg/hXQTRpB9hJ) is where questions get answered — ask there and the team replies in the open, where the answer helps the next builder too. Show what you built and request features there as well. Bugs: [GitHub issues](https://github.com/ArrivaMail/arrivamail/issues). Account-specific help: support@arrivamail.com.

## Brand

| | |
|---|---|
| <img src="assets/logo.svg" alt="ArrivaMail logo" width="220"> | Logo — [`assets/logo.svg`](assets/logo.svg) |
| <img src="assets/logo-dark.svg" alt="ArrivaMail logo for dark backgrounds" width="220"> | Logo for dark backgrounds — [`assets/logo-dark.svg`](assets/logo-dark.svg) |
| <img src="assets/icon.svg" alt="ArrivaMail icon" width="56"> | App icon — [`assets/icon.svg`](assets/icon.svg) |

Colours: ArrivaMail Blue `#0b5cad` · Ink `#1a2332` · Night `#0f1b2d` · Sky `#8cc4ff`.

---

<p align="center"><a href="https://arrivamail.com">arrivamail.com</a> · <a href="mailto:support@arrivamail.com">support@arrivamail.com</a> · <a href="mailto:abuse@arrivamail.com">abuse@arrivamail.com</a></p>
