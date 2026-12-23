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

MIT license.
