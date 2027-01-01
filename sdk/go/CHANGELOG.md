# Changelog

## 0.2.1

- `WaitFor` now pauses for one second before asking again when the wait endpoint answers early, instead of looping with no pause (the same fix the PHP, Ruby, Java, Rust and .NET libraries received in 0.2.1).

## 0.2.0

First public release, after a full audit of every library.

- An API key is only sent over https (plain http works for localhost only).
- Redirects are never followed, so a key cannot reach another host.
- Every request has a time limit that outlasts the longest wait.
- A code that arrives before the wait starts is found, and is never returned twice.
