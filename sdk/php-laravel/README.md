<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail for Laravel

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

A Laravel mail transport, plus the full agent client in your container.

## Install

```bash
composer require arrivamail/laravel
```

Set `ARRIVAMAIL_API_KEY` and `ARRIVAMAIL_FROM_INBOX_ID` in `.env`, then add the mailer to `config/mail.php`:

```php
'mailers' => ['arrivamail' => ['transport' => 'arrivamail']],
```

```php
Mail::mailer('arrivamail')->to($user)->send(new WelcomeMail());

// The whole client, for agents: inboxes, wait for a code, reply
$code = app(\ArrivaMail\Client::class)->waitForCode($inboxId)['code'];
```

Reply-To, cc, bcc, attachments and embedded pictures are sent. Works with Laravel 10, 11, 12 and 13.

New accounts deliver up to one email a second for their first seven days. From our shared domain, the first email to each new recipient waits for your approval. For password resets and other mail to your users, [verify your own domain](https://arrivamail.com/docs/domains) first: mail from it goes straight out.

## Prices

Free: 3,000 emails a month. 50,000 for $16, 100,000 for $28, 200,000 for $69. Email addresses are free on every plan. [All prices](https://arrivamail.com/pricing)

[Website](https://arrivamail.com) · [Docs](https://arrivamail.com/docs/laravel) · [Full API](https://api.arrivamail.com/openapi.json) · support@arrivamail.com

MIT license.
