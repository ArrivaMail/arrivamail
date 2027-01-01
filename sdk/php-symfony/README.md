<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail for Symfony Mailer

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

A Symfony Mailer bridge for ArrivaMail: an `arrivamail://`
transport + transport factory that sends through the
[`arrivamail/arrivamail`](../php/) PHP client
(`POST /v1/messages/send`). Configure `MAILER_DSN` and keep using
the Mailer component exactly as you do today — `MailerInterface`,
`Email`, templated mail and all.

> **Code status — reviewed-not-run.** The transport's field mapping
> is the same one the shipped Laravel transport
> (`sdk/php-laravel/`) applies, and the base PHP client it sends
> through was live-verified 2026-12-17 (provision → inbox →
> simulate → `waitForCode` → verification job → send). The bridge
> classes themselves were written against the Symfony Mailer
> transport contracts (`AbstractTransport`,
> `AbstractTransportFactory`, `Dsn`) and were **not executed**:
> there is no PHP runtime or Symfony app on the build box, so no
> `php -l`, no Composer install and no live send is claimed for
> this package. Run the smoke in your app before relying on it.

## Install

```bash
composer require arrivamail/symfony-mailer
```

(The package publishes at launch; pre-launch, require the
arrivamail repo's `sdk/php-symfony/` by path — it in turn requires
`sdk/php/` as `arrivamail/arrivamail`.)

## Configure

Register the factory once, tagged so FrameworkBundle routes the
DSN to it:

```yaml
# config/services.yaml
services:
    ArrivaMail\Symfony\Transport\ArrivaMailTransportFactory:
        tags: ['mailer.transport_factory']
```

Then the whole configuration is the DSN:

```bash
# .env
MAILER_DSN=arrivamail://API_KEY@default
```

The DSN user is your ArrivaMail API key. Optional query options:

| Option     | Meaning                                                                 |
|------------|-------------------------------------------------------------------------|
| `inbox_id` | Send from this inbox id (overrides the message From resolution below)   |
| `from`     | A fixed From address — one of the account's inbox addresses             |
| `base_url` | API host override (local development); default `https://api.arrivamail.com` |

```
MAILER_DSN=arrivamail://API_KEY@default?inbox_id=inb_…&from=hello@example.com
```

## Send

Nothing ArrivaMail-specific at the call site:

```php
use Symfony\Component\Mime\Email;

$email = (new Email())
    ->from('hello@example.com')
    ->to('user@example.com')
    ->subject('Welcome')
    ->text('Plain body')
    ->html('<p>HTML body</p>');

$mailer->send($email);
```

Field mapping (the same mapping the Laravel transport applies):
`to`/`cc`/`bcc` address lists, `subject`, text and HTML bodies,
and attachments as base64 inline parts. The sending inbox resolves
in this order: an `X-ArrivaMail-Inbox-Id` header on the message,
the DSN `inbox_id` option, the DSN `from` option, then the
message's own From address (the API accepts it when it is one of
the account's inbox addresses).

Prefer wiring the transport yourself (tests, Messenger setups)?

```php
use ArrivaMail\Client;
use ArrivaMail\Symfony\Transport\ArrivaMailTransport;

$transport = new ArrivaMailTransport(new Client(), $inboxId, $fromAddress);
```

## Errors

ArrivaMail refusals surface as `ArrivaMail\ArrivaMailException`
carrying the API's typed error — `$e->errorCode`, `$e->nextAction`,
`$e->requestId` — so a cap refusal or a guardrail
`pending_approval` is visible in your logs with its next action,
not flattened into a generic transport failure. Note the send can
legitimately return `pending_approval` for a first send to a new
real recipient: the message is accepted and held for your sponsor's
approval, which the exception/response distinction in the base
client documents.

## Beyond Mailer

The bridge covers ordinary sending. The agent surface — inboxes,
`waitForCode`, the one-call verification job — is the base client,
registered as a service in the
[Symfony quickstart](../../docs/guides/quickstart-symfony.md);
the two compose: provision and verify with the client, send the
confirmation through Mailer.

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
