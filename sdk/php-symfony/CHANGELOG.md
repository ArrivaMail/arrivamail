# Changelog

## 0.2.1

- The transport now sends the message's Reply-To address (it was dropped, so replies to contact-form mail went to the sending address). The Laravel transport received this fix in 0.2.1.
- Embedded pictures now carry their content_id, so they render inline in the body (parity with the Laravel transport).
- Symfony 8 is now supported: the composer constraint allows symfony/mailer and symfony/mime ^8.0, and the transport factory implements create() itself, because Symfony Mailer 8 removed it from AbstractTransportFactory.

## 0.2.0

First public release, after a full audit of every library.

- An API key is only sent over https (plain http works for localhost only).
- Redirects are never followed, so a key cannot reach another host.
- Every request has a time limit that outlasts the longest wait.
- A code that arrives before the wait starts is found, and is never returned twice.
