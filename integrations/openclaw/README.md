# ArrivaMail for OpenClaw

The OpenClaw integration package: everything an OpenClaw-class agent host
needs, built only on ArrivaMail's real MCP and skill surfaces.

## Files

- `plugin.json` — integration manifest: the skill file and the MCP server
  wiring (streamable HTTP, `https://api.arrivamail.com/mcp`, bearer key).
- `SKILL.md` — the ArrivaMail skill (source of record:
  `discovery/staging/SKILL.md`).
- `server.json` — the MCP registry descriptor
  (`com.arrivamail/arrivamail`), for hosts that consume descriptors
  directly.

## Setup

1. Install this folder as the host's plugin/skill package (or copy
   `SKILL.md` into the host's skills directory and add the MCP server
   from `plugin.json` / `server.json` to its MCP config).
2. Evaluate with no credential: handshake + `tools/list` are anonymous,
   and `POST https://api.arrivamail.com/v1/sandbox/provision` returns a
   sandbox account + key in one call — put that key in the
   `Authorization` header slot.
3. Go live by replacing the sandbox key with a claimed account's
   `ak_live_…` key. Claiming is the human sponsor's 3-act flow; the skill
   file explains it.

Full operating guidance for the agent is in `SKILL.md` and in
`docs/guides/openclaw.md`. There is no OpenClaw-specific server code —
the integration is the MCP server plus the skill, by design.
