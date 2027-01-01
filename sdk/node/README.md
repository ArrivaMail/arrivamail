<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail: Node.js email API for AI agents" width="96">

# ArrivaMail: Node.js and TypeScript email API for AI agents and businesses

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

*Email infrastructure for AI agents. An inbox that sends, receives, and waits for the code or the reply.*

ArrivaMail is an email API and Node.js library for sending email, receiving email, running newsletters and giving AI agents their own inboxes. Create a real email address in one call, send transactional email and marketing campaigns, read replies as clean data, and wait for a sign-up code. It works with OpenAI, Claude, the Vercel AI SDK and MCP.

[Website](https://arrivamail.com) · [Docs](https://arrivamail.com/docs) · [Prices](https://arrivamail.com/pricing) · [llms.txt](https://api.arrivamail.com/llms.txt) · [OpenAPI](https://api.arrivamail.com/openapi.json) · [Claude and ChatGPT](https://api.arrivamail.com/docs/claude-and-chatgpt)

## Install

```bash
npm install arrivamail
```

Node 18 or newer. TypeScript types included. ES modules and CommonJS. No dependencies.

## Already have a Next.js app?

```bash
npx arrivamail add
```

It opens a free account, adds welcome, receipt and password-reset emails, and gives you an inbox at `/arrivamail` where you read and answer customers. It shows what it will do and asks first, never edits your code and installs no packages. `npx arrivamail add --undo` takes it out. Next.js 15 or newer.

## Quick start: send and receive email in Node.js

```js
import { ArrivaMail } from "arrivamail";

// No account yet? This makes one. No person, no card.
const { api_key } = await ArrivaMail.provision();
const mail = new ArrivaMail({ apiKey: api_key });

const inbox = await mail.createInbox();
console.log(inbox.address);      // a real address, ready to receive

// Use the address to sign up somewhere, then:
const { code } = await mail.waitForCode({ inboxId: inbox.id });

await mail.send({ fromInboxId: inbox.id, to: ["ada@example.com"], subject: "Hello", text: "It works." });
```

A code that arrives before you start waiting is still found, and the same code is never returned twice.

## Give your AI agent email

```js
import { agentTools } from "arrivamail/tools";
const tools = agentTools(mail);

tools.openai;                              // OpenAI function tools
tools.anthropic;                           // Claude tools
tools.aiSdk(await import("ai"));           // Vercel AI SDK tools
await tools.run(name, args);               // run the tool the model picked
```

Seven tools: create an inbox, wait for a code, wait for a link, list messages, read a message, send, reply.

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

## For AI agents: start here

| You need | Use |
|---|---|
| The service in one file | [llms.txt](https://api.arrivamail.com/llms.txt) |
| The full reference | [llms-full.txt](https://api.arrivamail.com/llms-full.txt) |
| Every endpoint | [openapi.json](https://api.arrivamail.com/openapi.json) (OpenAPI 3.1) |
| An agent skill | [SKILL.md](https://api.arrivamail.com/SKILL.md) |
| MCP with an API key | `https://api.arrivamail.com/mcp` (25 tools) |
| MCP with sign-in, for Claude and ChatGPT | `https://api.arrivamail.com/mcp/connect` (53 tools) |
| A first key, with no person and no card | `ArrivaMail.provision()` |

Errors carry a `code` and a `nextAction`, so an agent knows what to do next. A timed-out wait is a normal result, not an error.

```js
import { ArrivaMailError } from "arrivamail";

try {
  await mail.send({ fromInboxId: inbox.id, to: ["ada@example.com"], subject: "Hello", text: "Hi" });
} catch (e) {
  if (e instanceof ArrivaMailError) console.log(e.code, e.nextAction);
}
```

## Common tasks in Node.js

| Task | Call |
|---|---|
| Create an email address | `mail.createInbox()` |
| Send an email | `mail.send({ fromInboxId, to, subject, text })` |
| Send many emails | `mail.batchSend([...])` |
| Schedule an email | `mail.schedule({ from_inbox_id, to, subject, text, send_at })` |
| Reply to an email | `mail.reply(messageId, { text })` |
| Read the inbox | `mail.listMessages(inboxId)` |
| Search email | `mail.search("invoice")` |
| Wait for a code, link or message | `mail.waitForCode({ inboxId })`, `mail.waitForLink({ inboxId })`, `mail.waitForMessage({ inboxId })` |
| Send from a template | `mail.sendTemplate(templateId, { ... })` |
| Add a contact | `mail.createContact({ email })` |
| Get a webhook when mail arrives | `mail.createWebhook({ url, events })` |
| See a message's Arrival Record | `mail.getMessageRecord(messageId)` |
| Test with a pretend email | `mail.simulate(inboxId)` |
| Call any other endpoint | `mail.request("GET", "/v1/campaigns")` |

Contacts, broadcasts, templates and webhooks open once a person has claimed the free account. `provision()` returns the `claim_url` to give them.

## Prices

| Plan | Price a month | Emails included |
|---|---|---|
| Free | $0 | 3,000 |
| 50,000 | $16 | 50,000 |
| 100,000 | $28 | 100,000 |
| 200,000 | $69 | 200,000 |

Email addresses are free on every plan. Sent and received email count together. Email beyond your plan is billed per email: $0.72 per 1,000, or $0.34 on the 200,000 plan. Paid plans start with 5 days free. [All prices](https://arrivamail.com/pricing).

## Settings

| Setting | Environment variable | Default |
|---|---|---|
| API key | `ARRIVAMAIL_API_KEY` | none |
| Base URL | `ARRIVAMAIL_BASE_URL` | `https://api.arrivamail.com` |

Your key is only ever sent over https, and never follows a redirect to another host. Every request has a time limit.

## Questions

**How do I send email from Node.js?** Install `arrivamail`, create an inbox, and call `mail.send()`. You do not need your own mail server or domain to start.

**How do I give an AI agent its own email address?** Call `mail.createInbox()`, or connect the agent to the MCP server. The address can receive mail at once.

**Is there a daily sending limit?** No. No daily limit and no monthly ceiling. New accounts deliver up to one email a second for their first seven days, and a person approves the first email to each new recipient unless you change that setting.

**Can I send newsletters and marketing email?** Yes, to people who agreed to get them. Cold outreach and purchased lists are not allowed.

**Is it a Resend, SendGrid or Mailgun alternative?** Yes. Compare it with [Resend](https://arrivamail.com/vs-resend), [SendGrid](https://arrivamail.com/vs-sendgrid) and [Mailgun](https://arrivamail.com/vs-mailgun).

**Is it free?** Yes, for 3,000 emails a month, with no card.

## Help

support@arrivamail.com · [GitHub](https://github.com/ArrivaMail/arrivamail) · [Changelog](https://github.com/ArrivaMail/arrivamail/blob/main/sdk/node/CHANGELOG.md)

MIT license.
