<p align="center">
  <a href="https://arrivamail.com"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ArrivaMail/arrivamail/main/assets/logo-dark.svg">
    <img src="https://raw.githubusercontent.com/ArrivaMail/arrivamail/main/assets/logo.svg" alt="ArrivaMail" width="300">
  </picture></a>
</p>

# Next.js starter

Welcome emails, Stripe receipts and password resets, and an inbox where you read and answer your customers. Templates are written in React.

```bash
npx degit ArrivaMail/arrivamail/starters/nextjs my-app
cd my-app && npm install && npm run dev
```

That is all the setup. The first run opens a free ArrivaMail account, makes your email address and saves the settings.

Open http://localhost:3000/inbox and press **Try it with a practice customer**. You send a receipt, a pretend customer writes back, and you answer in the same conversation.

## What is in it

- `emails/`: the templates. `npm run email` shows them in your browser; the first run offers to install the preview tool.
- `lib/emails.ts`: one function for each email. Retries never send the same email twice.
- `app/api/stripe/webhook/route.ts`: sends a receipt when an order is paid. In Stripe, point a webhook at `/api/stripe/webhook` with the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then put its signing secret in `STRIPE_WEBHOOK_SECRET`.
- `app/inbox/`: every conversation with a customer, and a box to answer. New email shows up by itself. On a live site it asks for `INBOX_PASSWORD`, which the first run makes for you.
- `npm test`: builds the app and checks all of this. It sends no real email.

`sendPasswordReset` is ready to call from your own sign-in system. This starter does not include one, or a database.

## Deploy on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FArrivaMail%2Farrivamail%2Ftree%2Fmain%2Fstarters%2Fnextjs&project-name=my-app&repository-name=my-app&env=ARRIVAMAIL_API_KEY%2CARRIVAMAIL_INBOX_ID%2CARRIVAMAIL_FROM%2CINBOX_PASSWORD&envDescription=Run%20the%20app%20once%20on%20your%20computer.%20It%20makes%20all%20four%20and%20saves%20them%20in%20.env.local.&envLink=https%3A%2F%2Fgithub.com%2FArrivaMail%2Farrivamail%2Ftree%2Fmain%2Fstarters%2Fnextjs%23deploy-on-vercel)

1. Run the app once on your computer with the command above. It makes your settings and saves them in `.env.local`.
2. Open the link that the first run printed and confirm your email, so your account stays open. It is free and needs no card.
3. Press the button. Copy the four values it asks for from `.env.local`.
4. Your inbox is at `/inbox` on your new site. Any user name works, and the password is your `INBOX_PASSWORD`.

To show the app without sending anything, set `ARRIVAMAIL_DEMO=1` instead. It then uses made-up customers and ignores your key.

## Before you launch

- Send from your own verified domain, and that email goes straight out. From our shared domain, the first email to someone new waits for your approval: open the link the first run printed, then approve it. People who wrote to you first never wait.
- To get replies in this app on your own domain, publish its MX record, make an address on it, and set `ARRIVAMAIL_FROM` and `ARRIVAMAIL_INBOX_ID` to that address. Otherwise replies go wherever the domain's email goes today.
- Sign-ups are limited to 5 an hour for each visitor, in `lib/rate-limit.ts`. It covers one server. On Vercel and other serverless hosting, add a rate limit in your host's firewall settings too.
- Set the values from `.env.local` on your host. Without `INBOX_PASSWORD`, the inbox stays closed.

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.** [arrivamail.com](https://arrivamail.com)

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
