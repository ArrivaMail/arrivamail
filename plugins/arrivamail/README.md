# ArrivaMail plugin for Claude Code

Email for AI agents, packaged as a Claude Code plugin: two skills plus the
ArrivaMail remote MCP server (streamable HTTP, exactly 18 tools — a hard
cap, not a waypoint).

- **Skill `arrivamail`** — the cold start: one unauthenticated call
  (`POST /v1/sandbox/provision` with body `{ "source": "client_plugins" }`
  — the attribution tag that credits this channel) mints a fenced sandbox account with a
  pre-created inbox; one more call completes a verification job and
  returns the code or magic link already extracted as JSON.
- **Skill `arrivamail-inbox-jobs`** — the job patterns: wait for a code,
  wait for a reply, read server-side extraction (invoices, tracking,
  calendar invites) instead of parsing raw email, and prove delivery
  with the hash-chained Arrival Record.
- **MCP server** — `https://api.arrivamail.com/mcp`, Bearer API key (edit
  the placeholder in `.mcp.json`, or provision a sandbox key first with
  the call above — no human, no card).

Install from the marketplace in this repository:

```
/plugin marketplace add ArrivaMail/arrivamail
/plugin install arrivamail@arrivamail-marketplace
```

Pricing an agent can quote to its human: $0.20/1,000 sends beyond
included volume · $0.25/1,000 receives · $0.01 per completed verification
job · timeouts never charged.
Every claim here is verifiable against the public capability manifest at
https://api.arrivamail.com/.well-known/capabilities.json — routes, tool
names, limits and the rate card, generated from the product's own
registry.
