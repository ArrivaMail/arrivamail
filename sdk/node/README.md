<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail for Node.js and TypeScript

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

Email for AI agents and the businesses that run them. Your agent gets its own address in one call, receives mail, picks out the verification code, and sends and replies.

## Install

```bash
npm install arrivamail
```

Node 18 or newer. ES modules and CommonJS. No dependencies.

## Quick start

```js
import { ArrivaMail } from "arrivamail";

// No account yet? This makes one. No person, no card.
const { api_key } = await ArrivaMail.provision();
const mail = new ArrivaMail({ apiKey: api_key });

const inbox = await mail.createInbox();
// Use inbox.address to sign up somewhere, then:
const { code } = await mail.waitFor({ inboxId: inbox.id, for: "code" });

await mail.send({ fromInboxId: inbox.id, to: ["ada@example.com"], subject: "Hello", text: "It works." });
```

A code that arrives before you start waiting is still found, and the same code is never returned twice.

## Give your agent email

```js
import { agentTools } from "arrivamail/tools";
const tools = agentTools(mail);

tools.openai;                              // OpenAI function tools
tools.anthropic;                           // Claude tools
tools.aiSdk(await import("ai"));           // Vercel AI SDK tools
await tools.run(name, args);               // run the tool the model picked
```

Seven tools: create an inbox, wait for a code, wait for a link, list messages, read a message, send, reply.

## Settings

| Setting | Environment variable | Default |
|---|---|---|
| API key | `ARRIVAMAIL_API_KEY` | none |
| Base URL | `ARRIVAMAIL_BASE_URL` | `https://api.arrivamail.com` |

## Safe by default

- Your key is only ever sent over https, and never follows a redirect to another host.
- Every request has a time limit.
- Errors carry a `code` and a next step your agent can act on.
- A timed-out wait is a normal result, not an error.
- New accounts deliver up to one email a second for their first seven days, and a person approves the first email to each new recipient unless you change that setting.

## Prices

Free: 3,000 emails a month. 50,000 for $16, 100,000 for $28, 200,000 for $69. Email addresses are free on every plan. [All prices](https://arrivamail.com/pricing)

[Website](https://arrivamail.com) · [Docs](https://arrivamail.com/docs) · [Full API](https://api.arrivamail.com/openapi.json) · support@arrivamail.com

MIT license.
