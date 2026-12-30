---
name: arrivamail-inbox-jobs
description: Wait for an email result with ArrivaMail, such as a reply, an invoice or a delivery notice, and follow an email you sent. Use when a task pauses until an email arrives.
---

# Wait for an email

## A reply

1. Send with `send_message` and keep the time.
2. Call `wait_for_message` with `inbox_id`, `since` set to that time and `from_contains` set to the recipient's address.
3. If the status is `timeout`, call again with `since` set to the returned `cursor`. After about three minutes, stop and tell the person that nothing has arrived.
4. For a reply that may take hours, do not keep waiting. Tell the person, and look again later with `list_messages`.

Without `since`, only mail that arrives after the call starts counts.

## Login codes and sign-in links

These are hidden in what the tools return. When the person needs one, ask them to open the message in ArrivaMail and use it themselves. Do not ask them to paste it into the chat.

## Did it arrive?

`get_delivery_status` shows queued, sent, delivered, bounced or failed, with times. Report the status as it is: sent is not delivered.
