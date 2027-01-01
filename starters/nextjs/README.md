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
