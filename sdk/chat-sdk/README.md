<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# ArrivaMail adapter for the Vercel Chat SDK

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

An adapter for the Chat SDK (`chat` package) that treats email as a
chat platform, mapped honestly:

| Chat SDK concept | ArrivaMail |
|---|---|
| channel | an inbox |
| thread | a mail thread |
| inbound message | received mail (author = sender) |
| `thread.post()` | an email reply in the thread (threading set server-side) |
| `openDM(address)` | a not-yet-started thread to that address |
| typing indicator | no-op (email has none) |
| reactions / edit / delete | `NotImplementedError` — email has none of these, and the adapter says so instead of pretending |

The rival row this answers (Resend's `@resend/chat-sdk-adapter`)
adapts a *send-only* API: outbound mail wearing a chat interface.
This adapter is receive-first like the product: inbound mail arrives
through ArrivaMail webhooks and is dispatched into Chat handlers;
replies go out as real threaded email.

## Use

```ts
import { Chat } from "chat";
import { createArrivaMailAdapter } from "arrivamail-chat-sdk";

const chat = new Chat({
  userName: "arrivamail",
  adapters: {
    arrivamail: createArrivaMailAdapter({
      apiKey: process.env.ARRIVAMAIL_API_KEY,
      inboxId: "inb_…",                       // the inbox this bot speaks from
      webhookSecret: process.env.ARRIVAMAIL_WEBHOOK_SECRET,
    }),
  },
});

chat.onNewMention(async (thread, message) => {
  await thread.post(`Got it — your code was ${message.text}`);
});

// Route: POST /api/webhooks/arrivamail -> adapter.handleWebhook(request)
```

Register the webhook URL as an ArrivaMail endpoint
(`POST /v1/webhooks`, event `message.received`) and pass its secret:
when `webhookSecret` is set, the adapter verifies the
`webhook-signature` header (`v1,base64(HMAC-SHA256(secret,
id.timestamp.body))`) and returns 401 on mismatch. Without a secret
it accepts unsigned deliveries — the operator's explicit choice,
stated here rather than hidden.

## Semantics worth knowing

- **First post to a DM thread** sends a fresh email: the first line
  of the posted text becomes the subject, the remainder the body (a
  single-line post is both). The returned thread id is the real mail
  thread the send created.
- **Replies** go to the thread's latest message via the API's reply
  endpoint; if a thread somehow has no message, `postMessage` throws
  a descriptive error rather than inventing a recipient.
- **History** is fetched from the API (`fetchMessages` paginates by
  message-id cursor, chronological within a page, both directions);
  `persistThreadHistory` is false — email history lives server-side.
- **Attachments** on inbound mail surface as file attachments with
  name, MIME type and size (bytes are fetched via the API, not
  embedded in the chat message).

## Verification status

Verified 2026-12-17 on this box: `tsc --noEmit` clean against the
real `chat` package (v4.49.0, installed from npm) — the adapter is
checked against the SDK's own `Adapter` interface, not a paraphrase —
plus a runtime smoke (no network): thread-id encode/decode round
trips, channel derivation, `parseMessage` over a fixture ArrivaMail
message, `postableToText` over string/markdown/AST postables, and a
signed-webhook dispatch into a stub Chat instance (valid signature
dispatched; tampered signature returned 401).
