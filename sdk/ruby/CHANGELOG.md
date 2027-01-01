# Changelog

## 0.2.3

- The store page now lists what ArrivaMail does and what it costs. No other code changes.

## 0.2.2

- The guide now lists every feature and price. No other code changes.

## 0.2.1

- Waiting for mail pauses for a second before asking again if the server answers early.

## 0.2.0

First public release, after a full audit of every library.

- An API key is only sent over https (plain http works for localhost only).
- Redirects are never followed, so a key cannot reach another host.
- Every request has a time limit that outlasts the longest wait.
- A code that arrives before the wait starts is found, and is never returned twice.
