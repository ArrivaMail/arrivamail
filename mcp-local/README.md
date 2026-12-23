<img src="https://arrivamail.com/logo-512.png" alt="ArrivaMail" width="96">

# arrivamail-mcp-local

**ArrivaMail: Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up.**

A local **stdio MCP proxy** for [ArrivaMail](https://arrivamail.com) — email for AI agents.

ArrivaMail's MCP server is streamable HTTP (`POST /mcp`, JSON-RPC 2.0, the
same bearer tokens and scopes as the REST API). Some MCP clients only speak
stdio. This package bridges the two: it reads newline-delimited JSON-RPC on
stdin, forwards each message to `{ARRIVAMAIL_BASE_URL}/mcp` with your API key
as the bearer token, and streams the responses back on stdout — in order,
with zero dependencies (Node ≥ 18 stdlib only).

## Install

```sh
npm install -g arrivamail-mcp-local
# or run it without installing:
npx arrivamail-mcp-local
```

## Configuration

| Env var | Default | Meaning |
|---|---|---|
| `ARRIVAMAIL_API_KEY` | — | Bearer credential (`ak_live_…` / `ak_test_…` / inbox token). Optional for the handshake (`initialize` / `ping` / `tools/list` show the public evaluation set); `tools/call` requires one. |
| `ARRIVAMAIL_BASE_URL` | `https://api.arrivamail.com` | API origin; `/mcp` is appended. Point it at a local dev server (e.g. `http://127.0.0.1:8787`) for testing. |

No key yet? Provision one with a single unauthenticated REST call —
`POST /v1/sandbox/provision?source=npm_mcp_local` mints a fenced sandbox account + API key, with
inbox #1 pre-created.

## Claude Code

Add to your MCP config (`.mcp.json` in the project, or `~/.claude.json`):

```json
{
  "mcpServers": {
    "arrivamail": {
      "command": "npx",
      "args": ["-y", "arrivamail-mcp-local"],
      "env": {
        "ARRIVAMAIL_API_KEY": "ak_live_…",
        "ARRIVAMAIL_BASE_URL": "https://api.arrivamail.com"
      }
    }
  }
}
```

## Cursor (and other stdio MCP clients)

In `~/.cursor/mcp.json` (Cursor) — the same `mcpServers` shape works for
other stdio MCP hosts:

```json
{
  "mcpServers": {
    "arrivamail": {
      "command": "node",
      "args": ["/path/to/sdk/mcp-local/index.mjs"],
      "env": {
        "ARRIVAMAIL_API_KEY": "ak_live_…"
      }
    }
  }
}
```

## What you get

The server's tool catalogue (25 tools: `create_inbox`, `wait_for_code`,
`send_message`, …), scope-filtered by your credential: `tools/list` shows
only the tools your key's scopes can use, and calling a hidden tool returns
a typed `forbidden_scope` refusal naming the missing scopes.

## Behaviour notes

- Requests are forwarded strictly sequentially, so responses stay in
  request order.
- Notifications (no `id`) are forwarded but never answered.
- If the HTTP endpoint is unreachable, requests with an `id` get a
  JSON-RPC `-32000` error naming the URL and the cause; the proxy keeps
  running so the client can retry.
