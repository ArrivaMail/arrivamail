# Changelog

## 0.5.0

- New commands, so you can use ArrivaMail from a terminal: `signup`, `login`, `logout`, `whoami`, `inboxes`, `send`, `messages`, `read`, `wait`, `reply`, `usage` and `api`. Every command takes `--json`. The key is read from `ARRIVAMAIL_API_KEY` or a file only you can read, and is never printed. The library itself did not change.

## 0.4.2

- `waitFor` now pauses for one second before asking again when the wait endpoint answers early, instead of asking again at once.

## 0.4.1

- The guide now lists every feature and price. The library now reports its own version correctly. No other code changes.

## 0.4.0

- New command: `npx arrivamail add` puts email into a Next.js app you already have: a free account, welcome, receipt and password-reset emails, and an inbox where you answer customers. It shows its plan and asks first, never edits your code, installs no packages, and `--undo` takes it out. The library itself did not change.

## 0.3.0

- New command: `npx arrivamail switch` finds every place a project still sends through Resend and moves it to ArrivaMail. It changes nothing without `--apply`, and `--undo` puts everything back. The library itself did not change.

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
