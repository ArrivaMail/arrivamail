# One test for every library

![ArrivaMail](https://raw.githubusercontent.com/ArrivaMail/arrivamail/main/sdk/csharp/logo-96.png)

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

Each library runs the same checks against an ArrivaMail server started locally:

1. **golden**: create an inbox, receive a code that arrives before the wait starts, read the code.
2. **insecure**: a plain-http address is refused before the key is used.
3. **redirect**: a redirect is an error and the key never reaches the second host.
4. **encode**: an id with `/` or `?` in it stays one path segment.
5. **filter**: the sender filter really reaches the server.
6. **typed**: an API error arrives with its code.

`srv.mjs` is the go-between with the redirect trap. A library ships only when all six pass and the trap log is empty.
