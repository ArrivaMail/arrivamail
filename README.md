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
| [Next.js](starters/nextjs) | A sign-up form that sends a welcome email |
| [Python](starters/python) | A FastAPI app that sends a welcome email and reads the inbox |
| [Go](starters/go) | The same with the standard library only |
| [AI agent](starters/agent-inbox) | An agent that answers its own email with Claude |

**Testing email in your app?** [arrivamail-test](https://github.com/ArrivaMail/arrivamail-test) is a free tool that gives every test a real inbox and reads the sign-up code. It works with Playwright, Cypress, Vitest, Jest and pytest.

## Products and offerings

### Core email for agents
- **Persistent inboxes** — durable, real addresses (not disposable); mail is received, parsed, threaded and stored.
- **Send and receive** — the same inbox sends and replies with correct threading and receives from any sender on the internet.
- **Wait for the code or the reply** — one call blocks until a verification code, sign-in link or reply arrives and returns it already extracted. Only mail that arrives after the request is matched.
- **Verification jobs** — one call runs a whole sign-up verification and returns the code; billed only when it completes.
- **Reply jobs** — wait for and return a reply as one billable unit, charged only on completion.
- **Attachment extraction** — pull structured data out of received documents and receipts.
- **Search, threads and scheduling** — search messages, read whole threads, schedule sends.

### Intelligent Analytics
- **Clicks from real people**: machines that open every link in a big send are left out.
- **Sales from each email**: report a sale with one request, and see what each email sold and how much came after a click.
- **A/B tests**: try up to four versions. The winner goes to everyone else.
- **Best time to send**: based on when your own readers open and click.
- **Reasons for failure**: results for each mail provider, in plain words.

Included in every plan. [See Intelligent Analytics](https://arrivamail.com/email-analytics).

### Control and safety
- **Human approval guardrails** — from our shared domain, the first send to a new recipient waits for one human approval (remembered afterwards). Email from your own verified domain is not held unless you choose it.
- **Allowlists, sending and spending caps** — per inbox and per account; pause an inbox or the whole account at any time.
- **Audit log** — every send, approval and refusal is recorded.
- **Typed errors** — every refusal says exactly what to do next, including the upgrade or claim path.
- **Test mode** — free and unmetered on every plan.

### Platform
- **Hosted MCP server** — 25 tools: create, list, get and delete inboxes; list, get, search and thread messages; wait for a message or a code; send, reply and schedule; delivery status; usage and limits; attachment extraction; recipient proposals; automations; the event feed; and switching from another provider.
- **REST API** with cursor pagination and one error shape.
- **SMTP** at `smtp.arrivamail.com`, ports 587 and 465, with your API key as the password. [Guide](https://arrivamail.com/docs/smtp).
- **One-off email first** — password resets and receipts leave before your own campaign mail.
- **Signed webhooks** — HMAC-SHA256 signatures, retries, replay and a dead-letter queue.
- **Automations** — event-triggered, versioned JSON workflows (conditions, delays, wait-for-event, send).
- **Smart Labels** — classify inbound mail with a model endpoint you bring.
- **Bring your own domain** — send under your own verified domain and reputation (SPF, DKIM and DMARC aligned).
- **Pods** (Fleet) — group inboxes for multi-agent and multi-tenant setups.
- **OAuth 2.1 with PKCE** for third-party apps, and **SSO (OIDC and SAML) with team MFA** for sponsors.
- **Libraries for 10 languages: Node.js/TypeScript, Python, Go, Rust, .NET, Java, PHP, Ruby, Elixir and Dart.** Plus Laravel, Symfony, NestJS, Better Auth, the Vercel Chat SDK, a CLI and a local MCP bridge. See [sdk](sdk).
- **Ready-made agent tools** for OpenAI, Claude, the Vercel AI SDK, LangChain and LangGraph, inside the Node and Python libraries.

### Works with
Quickstarts for 25 stacks: Next.js, Nuxt, SvelteKit, Remix, Astro, Express, Vercel Functions, Vercel AI SDK, Cloudflare Workers, AWS Lambda, Supabase Edge, LangChain, CrewAI, Mastra, FastAPI, Django, Flask, Rails, Laravel, WordPress, Spring Boot, .NET, Go, Rust (Axum) and Elixir (Phoenix).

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
