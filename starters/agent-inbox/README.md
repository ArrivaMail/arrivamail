<p align="center">
  <a href="https://arrivamail.com"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/logo-dark.svg">
    <img src="../../assets/logo.svg" alt="ArrivaMail" width="300">
  </picture></a>
</p>

# An AI agent with its own inbox

It waits for email, writes an answer with Claude, and replies in the same thread. One file, nothing to install. Node 20.12+.

```bash
npx degit ArrivaMail/arrivamail/starters/agent-inbox my-agent
cd my-agent && npm run setup && npm start
```

Send an email to the address setup printed. For real answers, add `ANTHROPIC_API_KEY=...` to `.env`. Set `MODEL` to use another Claude model.

## Good to know

- The first reply to someone new waits for your approval. Open the link setup printed, then approve it.
- Anyone can write to your agent. It treats every email as text from a stranger and gets no tools and no secrets. Keep that rule when you add your own.
- It does not answer automatic email, so two robots never write to each other forever.

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.** [arrivamail.com](https://arrivamail.com)
