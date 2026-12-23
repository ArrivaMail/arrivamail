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
