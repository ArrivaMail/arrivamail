<p align="center">
  <a href="https://arrivamail.com"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/logo-dark.svg">
    <img src="../../assets/logo.svg" alt="ArrivaMail" width="300">
  </picture></a>
</p>

# Next.js starter

A sign-up form that sends a welcome email, and an inbox you can see while you build. Next.js 16, no email library to install.

```bash
npx degit ArrivaMail/arrivamail/starters/nextjs my-app
cd my-app && npm install && npm run setup && npm run dev
```

Open http://localhost:3000. To see mail arrive, send an email to the address `npm run setup` printed and reload the page.

## Before you launch

- The first email to someone new waits for your approval. Open the link `npm run setup` printed, then approve it.
- Add a rate limit in `app/actions.ts`, so nobody can use your form to email strangers.
- Set the three values from `.env.local` on your host. The inbox is hidden on a live site.

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.** [arrivamail.com](https://arrivamail.com)
