<p align="center">
  <a href="https://arrivamail.com"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/logo-dark.svg">
    <img src="../../assets/logo.svg" alt="ArrivaMail" width="300">
  </picture></a>
</p>

# Python starter

A FastAPI app with a sign-up route that sends a welcome email and a route that reads your inbox.

```bash
npx degit ArrivaMail/arrivamail/starters/python my-app
cd my-app && pip install -r requirements.txt
python setup_account.py && uvicorn main:app
```

Try it at http://127.0.0.1:8000/docs. To see mail arrive, send an email to the address setup printed and open `/inbox`.

## Before you launch

- The first email to someone new waits for your approval. Open the link setup printed, then approve it.
- Add a rate limit to `/signup`, so nobody can use it to email strangers.
- Put your own sign-in in front of `/inbox`. A server behind a proxy sees every visitor as local.

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.** [arrivamail.com](https://arrivamail.com)
