// npx arrivamail signup | login | whoami | inboxes | send | messages | read | wait | reply | usage | api
//
// Rules it keeps:
//  - The key comes from ARRIVAMAIL_API_KEY, or from a file only you can read. It is never printed.
//  - A key is never taken from the command line, where other programs and the shell history can see it.
//  - Answers go to stdout and notes go to stderr, so --json can be piped.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { ArrivaMail, ArrivaMailError } from "./arrivamail.mjs";

class Stop extends Error {}
const file = () => path.join(process.env.ARRIVAMAIL_CONFIG_DIR ?? path.join(os.homedir(), ".arrivamail"), "credentials.json");
const load = () => { try { return JSON.parse(fs.readFileSync(file(), "utf8")); } catch { return {}; } };
function save(c) {
  const f = file(), tmp = `${f}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(tmp, JSON.stringify(c, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, f);
}
const note = (s) => process.stderr.write(s + "\n");
// Email text comes from strangers: control characters must not reach the terminal.
const clean = (s) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");
const line = (s) => clean(s).replace(/\s+/g, " ").trim();
const addr = (a) => line(Array.isArray(a) ? a.map(addr).join(", ") : typeof a === "object" && a ? a.address ?? a.email ?? "" : a);

async function stdin() {
  let s = "";
  for await (const c of process.stdin.setEncoding("utf8")) s += c;
  return s;
}
function client() {
  const c = load(), env = process.env;
  if (env.ARRIVAMAIL_API_KEY) return new ArrivaMail();
  if (!c.api_key) throw new Stop("No API key found. Open a free account:  npx arrivamail signup\nOr set ARRIVAMAIL_API_KEY, or run:  npx arrivamail login");
  // A saved key goes only to the host it was saved for.
  return new ArrivaMail({ apiKey: c.api_key, baseUrl: c.base_url ?? "https://api.arrivamail.com" });
}
/** The inbox named by id or address, or the only one in the account. */
async function inboxOf(am, want) {
  if (want && !want.includes("@")) return want;
  const all = (await am.listInboxes()).data ?? [];
  const hit = want ? all.find((i) => i.address?.toLowerCase() === want.toLowerCase()) : all.length === 1 ? all[0] : null;
  if (hit) return hit.id;
  throw new Stop(want ? `No inbox called ${want} in this account.` : all.length ? "This account has more than one inbox. Add --inbox with an id or an address." : "This account has no inbox yet. Run:  npx arrivamail inboxes create");
}
async function bodyOf(v) {
  const text = v.text === "-" ? await stdin() : v.text;
  const html = v.html ? fs.readFileSync(v.html, "utf8") : undefined;
  if (!text && !html) throw new Stop('Add --text "your message", --text - to read it from a pipe, or --html file.html');
  return { ...(text ? { text } : {}), ...(html ? { html } : {}) };
}
const one = (p, what) => { if (!p[0]) throw new Stop(`Add the ${what}.`); return p[0]; };
const S = { type: "string" }, M = { type: "string", multiple: true }, B = { type: "boolean" };
const sent = (r) => r.status === "pending_approval"
  ? `Waiting for approval: ${r.id}\nThe account owner approves the first email to a new person. Do not send it again.`
  : `${line(r.status ?? "accepted")}: ${r.id}`;
const number = (s, name) => { if (s === undefined) return; const n = Number(s); if (!Number.isInteger(n) || n < 1) throw new Stop(`--${name} needs a whole number above zero.`); return n; };

export const COMMANDS = {
  signup: {
    use: "signup [--name my-app]", does: "open a free account and save its key on this computer", opts: { name: S, force: B },
    async run(v) {
      if (load().api_key && !v.force) throw new Stop("A key is already saved on this computer. Add --force to open another account and replace it.");
      const r = await ArrivaMail.provision({ name: v.name });
      save({ api_key: r.api_key, account_id: r.account_id, ...(process.env.ARRIVAMAIL_BASE_URL ? { base_url: process.env.ARRIVAMAIL_BASE_URL } : {}) });
      const out = { account_id: r.account_id, inbox: r.inbox && { id: r.inbox.id, address: r.inbox.address, expires_at: r.inbox.expires_at }, claim_url: r.claim_url };
      return [out, `Your address: ${addr(r.inbox)}\nKeep the account: open this link and confirm your email.\n  ${line(r.claim_url)}\nUntil then the key lasts 7 days and this address about 3.\nKey saved in ${file()}`];
    },
  },
  login: {
    use: "login < key.txt", does: "save a key you already have, read from a pipe", opts: {},
    async run() {
      if (process.stdin.isTTY) throw new Stop("Pipe the key in, so it stays out of your shell history:  npx arrivamail login < key.txt");
      const key = (await stdin()).trim();
      if (!/^[\x21-\x7e]+$/.test(key)) throw new Stop("That is not a key. Send the key alone, on one line.");
      const baseUrl = process.env.ARRIVAMAIL_BASE_URL;
      await new ArrivaMail({ apiKey: key, baseUrl }).listInboxes(); // refuse a key that does not work
      save({ api_key: key, ...(baseUrl ? { base_url: baseUrl } : {}) });
      return [{ saved: true }, `Key checked and saved in ${file()}`];
    },
  },
  logout: {
    use: "logout", does: "remove the saved key from this computer", opts: {},
    async run() { fs.rmSync(file(), { force: true }); return [{ removed: true }, "The saved key was removed. It still works elsewhere until you delete it in the dashboard."]; },
  },
  whoami: {
    use: "whoami", does: "show which account this key belongs to", opts: {},
    async run() { const r = await client().request("GET", "/v1/me"); return [r, `Account: ${line(r.account_id ?? r.id)}`]; },
  },
  inboxes: {
    use: "inboxes [create [--label Work] | delete <id> --yes]", does: "list, create or delete email addresses", opts: { label: S, yes: B },
    async run(v, p) {
      const am = client();
      if (!p[0] || p[0] === "list") { const r = await am.listInboxes(); return [r, (r.data ?? []).map((i) => `${i.id}  ${addr(i)}`).join("\n") || "No inboxes yet."]; }
      if (p[0] === "create") { const r = await am.createInbox(v.label ? { label: v.label } : {}); const { inbox_token, ...out } = r; return [out, `${addr(r)}\n${r.id}`]; }
      if (p[0] === "delete") {
        const id = one(p.slice(1), "inbox id");
        if (!v.yes) throw new Stop(`This deletes ${id}. Add --yes to go ahead.`);
        return [await am.deleteInbox(id), `Deleted ${id}`];
      }
      throw new Stop(`Unknown: inboxes ${p[0]}`);
    },
  },
  send: {
    use: 'send --to ana@example.com --subject "Hello" --text "Hi"', does: "send an email", opts: { to: M, cc: M, bcc: M, subject: S, text: S, html: S, inbox: S, from: S, key: S },
    async run(v) {
      if (!v.to) throw new Stop("Add --to with an email address.");
      if (!v.subject) throw new Stop("Add --subject.");
      const body = await bodyOf(v), am = client();
      const who = v.from ? { from: v.from } : { fromInboxId: await inboxOf(am, v.inbox) };
      const r = await am.send({ ...who, to: v.to, ...(v.cc ? { cc: v.cc } : {}), ...(v.bcc ? { bcc: v.bcc } : {}), subject: v.subject, ...body }, { idempotencyKey: v.key });
      return [r, sent(r)];
    },
  },
  messages: {
    use: "messages [--inbox id] [--unread] [--search words] [--limit 20]", does: "list email", opts: { inbox: S, unread: B, search: S, limit: S },
    async run(v) {
      const am = client(), r = await am.listMessages(await inboxOf(am, v.inbox), { unread: v.unread, q: v.search, limit: number(v.limit, "limit") });
      return [r, (r.data ?? []).map((m) => `${m.id}  ${addr(m.from)}  ${line(m.subject)}`).join("\n") || "No email here."];
    },
  },
  read: {
    use: "read <message id>", does: "show one email", opts: { "keep-unread": B },
    async run(v, p) {
      const m = await client().getMessage(one(p, "message id"), { markRead: !v["keep-unread"] });
      return [m, `From: ${addr(m.from)}\nTo: ${addr(m.to)}\nSubject: ${line(m.subject)}\n\n${clean(m.text ?? m.body_text ?? "(no plain text; add --json to see all of it)")}`];
    },
  },
  wait: {
    use: "wait [--for code|link|reply|message] [--timeout 60] [--inbox id]", does: "wait for an email, and print its code or link", opts: { for: S, timeout: S, inbox: S, from: S, subject: S, since: S },
    async run(v) {
      const am = client();
      const r = await am.waitFor({ inboxId: await inboxOf(am, v.inbox), for: v.for ?? "message", timeout: number(v.timeout, "timeout") ?? 60, fromContains: v.from, subjectContains: v.subject, since: v.since });
      if (r.status !== "matched") return [r, r.held ? `Email arrived but is held for the account owner.\n${line(r.held.message)}` : "Nothing arrived in time.", 3];
      const link = r.link ?? r.links?.[0];
      return [r, line(r.code ?? (typeof link === "object" ? link?.url ?? link?.href : link) ?? `${r.message?.id}  ${addr(r.message?.from)}  ${line(r.message?.subject)}`)];
    },
  },
  reply: {
    use: 'reply <message id> --text "Thanks"', does: "answer an email", opts: { text: S, html: S, all: B, key: S },
    async run(v, p) {
      const id = one(p, "message id"), r = await client().reply(id, { ...(await bodyOf(v)), replyAll: v.all }, { idempotencyKey: v.key });
      return [r, sent(r)];
    },
  },
  usage: {
    use: "usage", does: "show what this account has used", opts: {},
    async run() { const r = await client().usage(); return [r, JSON.stringify(r, null, 2)]; },
  },
  api: {
    use: "api GET /v1/domains [--data '{...}']", does: "call any other part of the API", opts: { data: S, key: S },
    async run(v, p) {
      const method = one(p, "method, such as GET").toUpperCase(), to = one(p.slice(1), "path, such as /v1/domains");
      if (!/^(GET|POST|PUT|PATCH|DELETE)$/.test(method) || !to.startsWith("/v1/")) throw new Stop("Use a method and a path that starts with /v1/, such as:  api GET /v1/domains");
      let data;
      try { data = v.data === undefined ? undefined : JSON.parse(v.data === "-" ? await stdin() : v.data); } catch { throw new Stop("--data is not valid JSON."); }
      const r = await client().request(method, to, data, { idempotencyKey: v.key });
      return [r, JSON.stringify(r, null, 2)];
    },
  },
};

export async function mainCommand(argv) {
  const [name, ...rest] = argv, c = COMMANDS[name];
  let v, p;
  try { ({ values: v, positionals: p } = parseArgs({ args: rest, options: { ...c.opts, json: B, help: { type: "boolean", short: "h" } }, allowPositionals: true })); }
  catch (e) { note(`${e.message}\nUsage: npx arrivamail ${c.use}`); return 2; }
  if (v.help) { console.log(`npx arrivamail ${c.use}\n\n${c.does}\n--json prints the whole answer as JSON.`); return 0; }
  try {
    const [data, text, code = 0] = await c.run(v, p);
    console.log(v.json ? JSON.stringify(data, null, 2) : text);
    return code;
  } catch (e) {
    if (e instanceof Stop) { note(e.message); return 2; }
    if (e instanceof ArrivaMailError) { if (v.json) console.log(JSON.stringify({ error: { code: e.code, message: e.message, next_action: e.nextAction } }, null, 2)); note(`${clean(e.message)}${e.nextAction ? `\n${clean(e.nextAction)}` : ""}`); return 1; }
    note(e?.code === "ENOENT" ? `File not found: ${e.path}` : String(e?.message ?? e)); return 1;
  }
}
