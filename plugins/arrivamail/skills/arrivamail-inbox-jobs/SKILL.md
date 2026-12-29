---
name: arrivamail-inbox-jobs
description: Wait for an email result with ArrivaMail, such as a sign-up verification code, a sign-in link or a reply. Use when a task pauses until an email arrives.
---

# Wait for an email

## A verification code or sign-in link

1. Pick or create an inbox with the arrivamail tools.
2. Note the time, then cause the email, for example by entering the address in the sign-up form the person asked you to complete.
3. Call `wait_for_code` with `inbox_id` and `since` set to the time from step 2.
4. If the status is `timeout`, call again with `since` set to the returned `cursor`. After about three minutes, stop and tell the person that nothing has arrived.

Without `since`, only mail that arrives after the call starts counts. Use a code only for the sign-up it belongs to.

## A reply

1. Send with `send_message` and keep the time.
2. Call `wait_for_message` with `since` and `from_contains` set to the recipient's address.
3. For a reply that may take hours, do not keep waiting. Tell the person, and look again later with `list_messages`.

## Did it arrive?

`get_delivery_status` shows queued, sent, delivered, bounced or failed, with times. Report the status as it is: sent is not delivered.
