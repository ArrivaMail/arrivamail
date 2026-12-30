# ArrivaMail

![ArrivaMail logo](assets/icon.png)

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

Give Claude real email addresses. Ask it to create an address, read and search mail, wait for a reply, send, reply and schedule.

## What is inside

- **The ArrivaMail connector**, `https://api.arrivamail.com/mcp/connect`, with 53 tools for inboxes, messages, waiting, sending, attachments, domains, templates, contacts, broadcasts, automations, webhooks and logs.
- **Skill `arrivamail`**: find or make an address, read, search, send and reply.
- **Skill `arrivamail-inbox-jobs`**: wait for a reply or another expected email, and follow one you sent.

## Connect

You sign in with your email on arrivamail.com and approve what Claude may do. There is no key to paste. New here? The same step opens a free account, with no card.

## What it sends, and where

The plugin runs no code on your computer. The connector sends your requests to ArrivaMail at `api.arrivamail.com` and nowhere else. Sending an email delivers it to the recipients you name. Login codes and sign-in links in your mail are hidden from Claude: open the message in ArrivaMail to read one. ArrivaMail does not train models on your messages.

## Install in Claude Code

```
/plugin install arrivamail --marketplace ArrivaMail/arrivamail
```

## Try it

- Create an ArrivaMail address for newsletters and tell me what it is.
- Tell me when a reply arrives in my Work inbox.
- Find the invoice I received this week and give me the total.
- Draft a broadcast to my Customers segment. Do not send it yet.
- Add my domain and tell me which DNS records to publish.

## Prices

| Plan | Price a month | Emails included |
|---|---|---|
| Free | $0 | 3,000 |
| 50,000 | $16 | 50,000 |
| 100,000 | $28 | 100,000 |
| 200,000 | $69 | 200,000 |

More email costs $0.72 per 1,000 on the 50,000 and 100,000 plans and $0.34 on the 200,000 plan. Sent and received mail count together. Every paid plan starts with 5 days free. See [pricing](https://arrivamail.com/pricing).

## Help

[Guide](https://api.arrivamail.com/docs/claude-and-chatgpt), [privacy policy](https://arrivamail.com/privacy), [terms](https://arrivamail.com/terms), support@arrivamail.com. License: MIT.
