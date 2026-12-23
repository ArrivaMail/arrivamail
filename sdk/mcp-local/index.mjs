#!/usr/bin/env node
// arrivamail-mcp-local — stdio <-> HTTP MCP proxy for ArrivaMail.
//
// Zero dependencies (Node >= 18 stdlib only). Reads newline-delimited
// JSON-RPC 2.0 messages on stdin, forwards each to
// {ARRIVAMAIL_BASE_URL}/mcp with ARRIVAMAIL_API_KEY as the bearer token,
// and writes each JSON-RPC response back to stdout, one per line, in
// request order. Notifications (no id) are forwarded but never answered,
// matching the MCP stdio convention.
//
// Config (environment):
//   ARRIVAMAIL_BASE_URL  default https://api.arrivamail.com
//   ARRIVAMAIL_API_KEY   bearer credential (ak_live_… / ak_test_… / inbox
//                        token). Optional for the handshake — the server
//                        answers initialize/ping/tools/list with the public
//                        evaluation set — but tools/call needs one.

import { createInterface } from "node:readline";

const baseUrl = (process.env.ARRIVAMAIL_BASE_URL ?? "https://api.arrivamail.com").replace(/\/$/, "");
const apiKey = process.env.ARRIVAMAIL_API_KEY;
{
  const u = new URL(baseUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) {
    process.stderr.write("arrivamail-mcp-local: ARRIVAMAIL_BASE_URL must use https (plain http only for localhost).\n");
    process.exit(1);
  }
}

const send = (obj) => process.stdout.write(JSON.stringify(obj) + "\n");
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function forward(message) {
  const headers = { "content-type": "application/json", accept: "application/json" };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  const res = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    redirect: "manual", // the endpoint never redirects; never carry the key elsewhere
    headers,
    body: JSON.stringify(message),
  });
  const text = await res.text();
  if (!text) return null; // notification accepted with an empty body
  try {
    return JSON.parse(text);
  } catch {
    return rpcError(message.id, -32000, `ArrivaMail MCP endpoint returned a non-JSON response (HTTP ${res.status}).`);
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

// Process strictly sequentially so responses stay in request order.
for await (const line of rl) {
  const trimmed = line.trim();
  if (!trimmed) continue;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    send(rpcError(null, -32700, "Parse error: line is not valid JSON."));
    continue;
  }
  const isNotification = message.id === undefined || message.id === null;
  try {
    const response = await forward(message);
    if (!isNotification && response) send(response);
  } catch (e) {
    if (!isNotification) {
      send(rpcError(message.id, -32000, `Could not reach the ArrivaMail MCP endpoint at ${baseUrl}/mcp: ${e?.message ?? e}. Check ARRIVAMAIL_BASE_URL and that the server is running.`));
    } else {
      console.error(`arrivamail-mcp-local: failed to forward notification ${message.method ?? "?"}: ${e?.message ?? e}`);
    }
  }
}
