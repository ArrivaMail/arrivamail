<p align="center">
  <a href="https://arrivamail.com"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/logo-dark.svg">
    <img src="../../assets/logo.svg" alt="ArrivaMail" width="300">
  </picture></a>
</p>

# Go starter

A small web server that sends a welcome email and reads your inbox. Go 1.22+, standard library only.

```bash
npx degit ArrivaMail/arrivamail/starters/go my-app
cd my-app && go run . setup && go run .
```

```bash
curl -X POST http://127.0.0.1:8080/signup -d '{"email":"you@example.com"}'
curl http://127.0.0.1:8080/inbox
```

## Before you launch

- The first email to someone new waits for your approval. Open the link setup printed, then approve it.
- Add a rate limit to `/signup`, so nobody can use it to email strangers.
- The server listens only on your own computer. Put your own sign-in in front of `/inbox` before you change that.

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.** [arrivamail.com](https://arrivamail.com)
