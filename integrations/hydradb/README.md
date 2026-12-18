# ArrivaMail for HydraDB

The HydraDB integration package. HydraDB is a memory/context layer; this
package wires ArrivaMail's mail surfaces next to it, using only
ArrivaMail's real REST and MCP surfaces. This is a packaging of the live
API — not a claim of a listing in any HydraDB marketplace.

## Files

- `plugin.json` — integration manifest: the skill file and the MCP
  server wiring (streamable HTTP, `https://api.arrivamail.com/mcp`,
  bearer key).
- `SKILL.md` — the ArrivaMail skill (the same skill file the OpenClaw
  package ships; source of record: `discovery/staging/SKILL.md`).
- `server.json` — the MCP registry descriptor
  (`com.arrivamail/arrivamail`).

## Why this pairing works

ArrivaMail messages arrive already extracted: verification codes, links,
order data and contact cards are structured JSON on the message
(`extracted`), and every message carries an Arrival Record — a
hash-chained event record retrievable in one call
(`GET /v1/messages/{id}/record`). An agent using a memory layer stores
the extracted facts and the record reference, not raw MIME, and can
re-fetch the underlying message at any time. Waits are server-side
(`wait_for_code` / `wait_for_reply` block and return the extracted
result), so no polling loop ever writes noise into memory.

## Setup

1. Add the MCP server from `plugin.json` / `server.json` to the host's
   MCP config (or call the REST API directly — same shapes).
2. Evaluate with no credential: `POST
   https://api.arrivamail.com/v1/sandbox/provision` returns a sandbox
   account + key in one call.
3. Go live by replacing the sandbox key with a claimed account's
   `ak_live_…` key (the sponsor's claim flow is in `SKILL.md`).

There is no HydraDB-specific server code — the integration is the REST
API plus the MCP server, by design.
