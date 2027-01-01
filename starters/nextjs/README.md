<p align="center">
  <a href="https://arrivamail.com"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/logo-dark.svg">
    <img src="../../assets/logo.svg" alt="ArrivaMail" width="300">
  </picture></a>
</p>

# Next.js starter

A sign-up form that sends a welcome email, Stripe receipts, a password-reset email, and an inbox you can see while you build. Templates are written in React.

```bash
npx degit ArrivaMail/arrivamail/starters/nextjs my-app
cd my-app && npm install && npm run setup && npm run dev
```

Open http://localhost:3000. To see mail arrive, send an email to the address `npm run setup` printed and reload the page.

## What is in it

- `emails/`: the templates. `npm run email` shows them in your browser; the first run offers to install the preview tool.
- `lib/emails.ts`: one function for each email. Retries never send the same email twice.
- `app/api/stripe/webhook/route.ts`: sends a receipt when an order is paid. In Stripe, point a webhook at `/api/stripe/webhook` with the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then put its signing secret in `STRIPE_WEBHOOK_SECRET`.
- `npm test`: builds the app and checks all of this. It sends no real email.

`sendPasswordReset` is ready to call from your own sign-in system. This starter does not include one, or a database.

## Before you launch

- Send from your own verified domain, and that email goes straight out. From our shared domain, the first email to someone new waits for your approval: open the link `npm run setup` printed, then approve it.
- Sign-ups are limited to 5 an hour for each visitor, in `lib/rate-limit.ts`. It covers one server. On serverless hosting, use your host's rate limiting.
- Set the values from `.env.local` on your host. The inbox is hidden on a live site.

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.** [arrivamail.com](https://arrivamail.com)
