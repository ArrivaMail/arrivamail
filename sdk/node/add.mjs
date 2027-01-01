// npx arrivamail add: puts email into an app you already have. Next.js first.
//
// Rules it keeps:
//  - It shows what it will do first, and changes nothing until you say yes (or pass --apply).
//  - It only adds files in folders named "arrivamail". It never edits your code and installs no packages.
//  - The account is opened before any file is written, so a failure leaves the app as it was.
//  - The key goes only into .env.local, never into a file git tracks, and is never printed.
//  - --undo takes out everything it added, except files you have changed since.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const KEEP = ".arrivamail-add", ENV = ".env.local", DOCS = "https://arrivamail.com/docs";
const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), "add");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return null; } };
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };
const isDir = (f) => { try { return fs.statSync(f).isDirectory(); } catch { return false; } };
const slash = (p) => p.split(path.sep).join("/");
class Stop extends Error {}

const deps = (root) => { const p = json(path.join(root, "package.json")); return p && { ...p.devDependencies, ...p.dependencies }; };

/** The Next.js app in this folder, or the only one inside a workspace. */
function findApp(root) {
  const d = deps(root);
  if (d?.next) return root;
  const inside = [];
  for (const top of ["apps", "packages", "web", "frontend", "client", "site"]) {
    const t = path.join(root, top); if (!isDir(t)) continue;
    for (const dir of [t, ...fs.readdirSync(t).map((n) => path.join(t, n))]) if (isDir(dir) && deps(dir)?.next) inside.push(dir);
  }
  if (inside.length === 1) return inside[0];
  if (inside.length) throw new Stop(`There is more than one Next.js app here. Choose one:\n${inside.map((i) => `  npx arrivamail add ${slash(path.relative(root, i))}`).join("\n")}`);
  throw new Stop(`${d ? "This project does not use Next.js, the only framework this command knows so far." : "There is no package.json here. Run this in your app's folder."}\nGuides for 60 other tools: ${DOCS}/guides`);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isSymbolicLink() || /^(node_modules|\.\w.*|dist|build|out|coverage|arrivamail)$/.test(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (/\.(m?[jt]sx?)$/.test(e.name) && fs.statSync(p).size < 5e5) out.push(p);
  }
  return out;
}

export function planAdd(start) {
  const root = findApp(start), d = deps(root);
  if (fs.existsSync(path.join(root, KEEP, "manifest.json"))) throw new Stop("ArrivaMail was already added to this app. To take it out: npx arrivamail add --undo");
  const version = json(path.join(root, "node_modules/next/package.json"))?.version ?? d.next, major = Number(/\d+/.exec(version)?.[0]);
  if (major && major < 15) throw new Stop(`This app uses Next.js ${major}. This command needs 15 or newer.\nTo add email by hand: ${DOCS}/nextjs`);
  const config = ["js", "mjs", "cjs", "ts", "mts"].map((x) => read(path.join(root, `next.config.${x}`))).find(Boolean) ?? "";
  if (/^\s*output\s*:\s*["']export["']/m.test(config)) throw new Stop(`This app is exported as plain files, so it has no server to send email from.\nSend from a small server instead: ${DOCS}/guides`);

  const src = !isDir(path.join(root, "app")) && !isDir(path.join(root, "pages")) && isDir(path.join(root, "src")) ? "src/" : "";
  const ts = fs.existsSync(path.join(root, "tsconfig.json")), from = path.join(TEMPLATES, ts ? "ts" : "js");
  const hasLayout = ["tsx", "jsx", "js", "ts"].some((x) => fs.existsSync(path.join(root, `${src}app/layout.${x}`)));
  const code = walk(path.join(root, src || ".")).map((f) => [slash(path.relative(root, f)), read(f)]);
  const webhook = code.find(([, s]) => /webhooks\.constructEvent/.test(s))?.[0];
  const files = [];
  const collect = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) collect(p); else files.push(slash(path.relative(from, p))); } };
  collect(from);
  const want = files.filter((f) => !(/arrivamail\/layout\./.test(f) && hasLayout) && !(/arrivamail\/stripe\//.test(f) && (!d.stripe || webhook))).sort();
  const taken = ["lib/arrivamail", "app/arrivamail", "app/api/arrivamail"].map((f) => src + f).filter((f) => fs.existsSync(path.join(root, f)));
  if (taken.length) throw new Stop(`This app already has ${taken.join(" and ")}. Move ${taken.length > 1 ? "them" : "it"} first, so nothing of yours is overwritten.`);

  // Where a new user or a password reset is probably handled. Shown as a hint, never edited.
  const hints = [];
  for (const [rel, s] of code) {
    if (/\.(test|spec|d)\.|(^|\/)(tests?|__tests__|scripts|migrations|emails?)\//.test(rel) || /^["']use client["']/.test(s.trim())) continue;
    const i = s.split("\n").findIndex((l) => !/^\s*(\/\/|\*|import\b)/.test(l) && /\b(users?|accounts?|customers?)\.(create|insert|insertOne)\(|\binsert\(\s*users?\b|insert into users?\b|\b(createUser|registerUser|signUpUser)\(|\bexport\s+(default\s+)?async\s+function\s+(signUp|signup|register)\b/i.test(l));
    if (i >= 0) hints.push(`${rel}:${i + 1}`);
  }
  return { root, src, from, files: want, webhook, stripe: !!d.stripe, hints: hints.slice(0, 3), hasKey: envValue(root, "ARRIVAMAIL_API_KEY") !== null };
}

const envFiles = [".env.local", ".env.development.local", ".env.development", ".env"];
function envValue(root, name) {
  for (const f of envFiles) { const m = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*["']?([^"'\\s#]+)`, "m").exec(read(path.join(root, f)) ?? ""); if (m) return m[1]; }
  return null;
}
const git = (root, ...a) => spawnSync("git", ["-C", root, ...a], { encoding: "utf8" });

async function api(env, method, route, key, body, idem) {
  const base = env.ARRIVAMAIL_BASE_URL ?? "https://api.arrivamail.com";
  let res; try {
    res = await fetch(base + route, { method, redirect: "error", signal: AbortSignal.timeout(20_000), headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { "content-type": "application/json" } : {}), ...(idem ? { "idempotency-key": idem } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new Stop("Could not reach ArrivaMail. Nothing was changed. Check your connection and run this again."); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Stop(`ArrivaMail said: ${j.error?.message ?? res.status} ${j.error?.next_action ?? ""}`.trim());
  return j;
}

async function account(root, env) {
  const key = envValue(root, "ARRIVAMAIL_API_KEY");
  if (!key) {
    const a = await api(env, "POST", "/v1/sandbox/provision", null, { source: "cli-add-nextjs" });
    return { fresh: true, key: a.api_key, inbox: a.inbox, claim: a.claim_url };
  }
  const { data } = await api(env, "GET", "/v1/inboxes", key);
  const named = envValue(root, "ARRIVAMAIL_INBOX_ID"), address = envValue(root, "ARRIVAMAIL_FROM");
  const inbox = data.find((i) => i.id === named) ?? data.find((i) => i.address === address) ?? data[0] ?? await api(env, "POST", "/v1/inboxes", key, { label: "app" });
  return { fresh: false, key, inbox };
}

export async function applyAdd(p, env = process.env) {
  if (git(p.root, "ls-files", "--error-unmatch", ENV).status === 0) throw new Stop(`git tracks ${ENV}, so a key must not be written there. Run: git rm --cached ${ENV}\nThen run this again. Nothing was changed.`);
  const a = await account(p.root, env);
  const dir = path.join(p.root, KEEP), man = { at: new Date().toISOString(), files: {}, env: [], ignore: null };
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, ".gitignore"), "*\n");
  const save = () => fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(man, null, 1));
  save();
  // The key's file is kept out of git before the key is written.
  if (git(p.root, "rev-parse", "--is-inside-work-tree").stdout?.trim() === "true" && git(p.root, "check-ignore", "-q", ENV).status !== 0) {
    const f = path.join(p.root, ".gitignore"), old = read(f), line = `${old && !old.endsWith("\n") ? "\n" : ""}${ENV}\n`;
    man.ignore = { line, made: old === null }; save(); fs.appendFileSync(f, line);
  }
  const f = path.join(p.root, ENV), old = read(f);
  const values = { ARRIVAMAIL_API_KEY: a.key, ARRIVAMAIL_INBOX_ID: a.inbox.id, ARRIVAMAIL_FROM: a.inbox.address, ...(a.claim ? { ARRIVAMAIL_CLAIM_URL: a.claim } : {}), ARRIVAMAIL_INBOX_PASSWORD: randomBytes(12).toString("base64url") };
  const names = Object.keys(values).filter((n) => envValue(p.root, n) === null);
  man.env = names; man.envMade = old === null; save();
  if (names.length) { fs.appendFileSync(f, `${old && !old.endsWith("\n") ? "\n" : ""}${names.map((n) => `${n}=${values[n]}`).join("\n")}\n`); if (old === null) fs.chmodSync(f, 0o600); }
  for (const rel of p.files) {
    const s = fs.readFileSync(path.join(p.from, rel), "utf8"), to = path.join(p.root, p.src + rel);
    man.files[p.src + rel] = sha(s); save(); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, s, { flag: "wx" });
  }
  // A real send, to ArrivaMail's own test address.
  let test = null;
  try {
    const m = await api(env, "POST", "/v1/messages/send", a.key, { from: envValue(p.root, "ARRIVAMAIL_FROM"), to: ["delivered@sim.arrivamail.test"], subject: "Your app can send email", text: "This is the test that npx arrivamail add sends." }, `add-test/${man.at}`);
    test = m.status;
  } catch (e) { test = `failed: ${e.message}`; }
  return { ...a, test, files: Object.keys(man.files), env: names };
}

export function undoAdd(start) {
  let root = start; if (!fs.existsSync(path.join(root, KEEP, "manifest.json"))) { try { root = findApp(start); } catch { /* say so below */ } }
  const man = json(path.join(root, KEEP, "manifest.json")); if (!man) throw new Stop("There is nothing to undo here.");
  const removed = [], left = [];
  for (const [rel, h] of Object.entries(man.files)) {
    const f = path.join(root, rel), s = read(f); if (s === null) continue;
    if (sha(s) !== h) { left.push(rel); continue; }
    fs.rmSync(f); removed.push(rel);
    for (let d = path.dirname(f); d !== root && fs.readdirSync(d).length === 0; d = path.dirname(d)) fs.rmdirSync(d);
  }
  const f = path.join(root, ENV), s = read(f);
  if (s !== null && man.env.length) {
    const rest = s.split("\n").filter((l) => !man.env.some((n) => l.startsWith(`${n}=`))).join("\n");
    if (man.envMade && !rest.trim()) fs.rmSync(f); else fs.writeFileSync(f, rest);
    removed.push(`${man.env.length} settings in ${ENV}`);
  }
  const g = path.join(root, ".gitignore"), gs = read(g);
  if (man.ignore && gs?.endsWith(man.ignore.line) && read(f) === null) { const rest = gs.slice(0, -man.ignore.line.length); if (man.ignore.made && !rest) fs.rmSync(g); else fs.writeFileSync(g, rest); }
  fs.rmSync(path.join(root, KEEP), { recursive: true, force: true });
  return { removed, left };
}

function planText(p, start) {
  const where = path.relative(start, p.root), o = [`Next.js app found${where ? ` in ${slash(where)}` : ""}. This will:`, ""];
  o.push(p.hasKey ? "  - Use the ArrivaMail key you already have" : "  - Open a free ArrivaMail account with its own email address (no card)");
  o.push("  - Add welcome, receipt and password-reset emails, ready to call", "  - Add an inbox at /arrivamail, where you read and answer customers");
  if (p.stripe && !p.webhook) o.push("  - Add a Stripe webhook at /api/arrivamail/stripe that sends receipts");
  o.push(`  - Save the settings in ${ENV}, and send a test email`, "", "New files:", ...p.files.map((f) => `  ${p.src}${f}`), "", "None of your files are edited, except .gitignore if it does not cover .env.local. No packages are installed.");
  return o.join("\n");
}
function doneText(p, r, start) {
  const ok = ["delivered", "queued", "sent", "accepted"].includes(r.test), sub = path.relative(start, p.root), lib = `${p.src}lib/arrivamail/emails`;
  const o = [ok ? "Done. Your app can send and receive email. The test email went out." : `The files are in place, but the test email did not go out (${r.test}).`, "", `Your address: ${r.inbox.address}`, ""];
  o.push("See it work:", `  ${sub ? `cd ${slash(sub)} && ` : ""}npm run dev`, "  Open /arrivamail and press \"Try it with a practice customer\".", "");
  o.push("Send your first welcome email. Add this after you save a new user:", `  import { sendWelcome } from "(path to)/${lib}";`, "  await sendWelcome(email);");
  if (p.hints.length) o.push(`  This looks like the place: ${p.hints.join(", ")}`);
  o.push(`  Or tell your AI agent: "Call sendWelcome from ${lib} after a new user is saved. An email that fails must not stop the sign-up."`, "");
  if (p.webhook) o.push(`Receipts: in ${p.webhook}, call sendReceipt(email, { id, total }) when an order is paid.`, "");
  else if (p.stripe) o.push("Receipts: in Stripe, add a webhook to /api/arrivamail/stripe for checkout.session.completed and checkout.session.async_payment_succeeded. Put its signing secret in STRIPE_WEBHOOK_SECRET.", "");
  if (r.claim) o.push("Keep the account (free, no card). Without this, the address lasts 3 days:", `  ${r.claim}`, "");
  o.push(`Before you go live: set the values from ${ENV} on your host, and send from your own domain: ${DOCS}/domains`, "To take it all out: npx arrivamail add --undo");
  return o.join("\n");
}

const HELP = `Usage: npx arrivamail add [folder] [option]

  (no option)  show what will be added, then ask. Changes nothing until you say yes
  --apply      add it without asking (for scripts and AI agents)
  --undo       take everything out again
  --json       the result as JSON

Works with Next.js 15 and newer. It never edits your code and installs no packages.`;

export async function mainAdd(argv, out = console.log, env = process.env, ask = null) {
  const known = ["--apply", "--undo", "--json", "--help", "-h"], flags = argv.filter((x) => x.startsWith("-")), has = (f) => flags.includes(f), bad = flags.find((f) => !known.includes(f));
  if (bad || has("--help") || has("-h")) { out(bad ? `Unknown option: ${bad}\n\n${HELP}` : HELP); return bad ? 2 : 0; }
  const start = path.resolve(argv.find((x) => !x.startsWith("-")) ?? ".");
  if (!isDir(start)) { out(`No such folder: ${start}`); return 2; }
  try {
    if (has("--undo")) { const r = undoAdd(start); out(has("--json") ? JSON.stringify(r) : `Taken out: ${r.removed.length ? r.removed.join(", ") : "nothing"}${r.left.length ? `\nYou changed these, so they are still there: ${r.left.join(", ")}` : ""}`); return 0; }
    const p = planAdd(start), show = { app: slash(path.relative(start, p.root)) || ".", files: p.files.map((f) => p.src + f), sign_up_hints: p.hints };
    if (!has("--json")) out(planText(p, start));
    let yes = has("--apply");
    if (!yes && !has("--json")) {
      if (!ask && process.stdin.isTTY && process.stdout.isTTY) ask = async (q) => { const rl = createInterface({ input: process.stdin, output: process.stdout }); try { return await rl.question(q); } finally { rl.close(); } };
      if (ask) { yes = /^\s*(y|yes)?\s*$/i.test(await ask("\nAdd it now? [Y/n] ")); if (!yes) out("Nothing was changed."); } else out("\nNothing was changed. To add it: npx arrivamail add --apply");
    }
    if (!yes) { if (has("--json")) out(JSON.stringify({ ...show, applied: false }, null, 1)); return 0; }
    const r = await applyAdd(p, env);
    out(has("--json") ? JSON.stringify({ ...show, applied: true, address: r.inbox.address, claim_url: r.claim ?? null, env_added: r.env, test_email: r.test }, null, 1) : `\n${doneText(p, r, start)}`);
    return String(r.test).startsWith("failed") ? 1 : 0;
  } catch (e) { if (!(e instanceof Stop)) throw e; out(has("--json") ? JSON.stringify({ error: e.message }) : e.message); return 2; }
}
