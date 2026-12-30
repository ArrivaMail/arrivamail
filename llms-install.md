# Install the ArrivaMail MCP server

For an AI coding agent such as Cline. ArrivaMail is a hosted server, so there is nothing to build.

## 1. Get a key

Ask the person whether they already have an ArrivaMail API key.

- **They have one:** ask them to paste it into the settings file in step 2 themselves.
- **They have none:** with their yes, open a free account. No card is needed.

```bash
curl -X POST "https://api.arrivamail.com/v1/sandbox/provision?source=cline"
```

The reply holds `api_key`, a ready `inbox` and a `claim_url`. Give the person the `claim_url`: opening it and confirming their email keeps the account. Unclaimed accounts expire after 7 days.

## 2. Add the server

Add this to `cline_mcp_settings.json`, inside `mcpServers`. Keep any servers already there.

```json
{
  "mcpServers": {
    "arrivamail": {
      "type": "streamableHttp",
      "url": "https://api.arrivamail.com/mcp",
      "headers": { "Authorization": "Bearer YOUR_ARRIVAMAIL_API_KEY" },
      "disabled": false,
      "autoApprove": []
    }
  }
}
```

If the client only runs local servers, use the bridge instead (Node 18 or later):

```json
{
  "mcpServers": {
    "arrivamail": {
      "command": "npx",
      "args": ["-y", "arrivamail-mcp-local"],
      "env": { "ARRIVAMAIL_API_KEY": "YOUR_ARRIVAMAIL_API_KEY" }
    }
  }
}
```

## 3. Check it

Call `list_inboxes`. It should return the inbox from step 1. A 401 means the key is missing or wrong.

## Good to know

- From the shared domain, the first email to a new person waits for the account owner's approval (`pending_approval`). Do not send it again.
- Some tools are hidden when the key does not have permission for them.
- Help: support@arrivamail.com
