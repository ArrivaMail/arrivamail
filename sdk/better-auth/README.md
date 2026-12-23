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
