# Changelog

## 0.2.4

- `wait_for` now pauses for one second before asking again when the wait endpoint answers early, instead of asking again at once.

## 0.2.3

- The guide now lists every feature and price. No other code changes.

## 0.2.2

- New guide: every feature, common tasks, and a section for AI agents. No code changes.

## 0.2.1

- New package description. No code changes.

## 0.2.0

First public release, after a full audit of every library.

- An API key is only sent over https (plain http works for localhost only).
- Redirects are never followed, so a key cannot reach another host.
- Every request has a time limit that outlasts the longest wait.
- A code that arrives before the wait starts is found, and is never returned twice.
