#!/usr/bin/env node
// npx arrivamail switch: finds every place a project still sends through Resend, and moves it to ArrivaMail.
//
// Rules it keeps:
//  - It runs on this computer only. It makes no network call and never prints a key.
//  - It changes nothing without --apply, keeps the originals, and --undo puts them back.
//  - The new key is read under a NEW name (RESEND_API_KEY -> ARRIVAMAIL_API_KEY). Address and key change in the same
//    deploy, so the running version keeps working until then, and going back is one revert.
//  - What it is not sure about it leaves alone and lists under "Needs you".
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const API = "https://api.arrivamail.com";
const KEEP = ".arrivamail-switch";
const SKIP_DIR = /^(node_modules|\.git|\.hg|\.svn|\.venv.*|venv|env|site-packages|__pycache__|\.next|\.nuxt|\.svelte-kit|\.turbo|\.cache|\.wrangler|\.vercel|\.terraform|dist|build|out|target|vendor|coverage|bower_components|\.gradle|\.idea|\.arrivamail-switch|.*\.egg-info)$/i;
const SKIP_FILE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|poetry\.lock|uv\.lock|Pipfile\.lock|composer\.lock|Gemfile\.lock|go\.sum|Cargo\.lock)$|\.(min\.js|map|png|jpe?g|gif|webp|ico|pdf|zip|gz|xz|tgz|woff2?|ttf|mp4|mov|mp3|sqlite3?|db|parquet|so|dylib|dll|exe|class|jar|pyc|log|csv)$/i;
const MAX = 2 * 1024 * 1024;

const isEnv = (f) => /(^|\/)\.?env(\.[\w.-]+)?$|\.env(\.[\w.-]+)?$/i.test(f) && !/\.(js|ts|mjs|cjs|py|rb|go|php|md)$/i.test(f);
const isExample = (f) => /(example|sample|template|dist)$/i.test(f);
const isDoc = (f) => /\.(md|mdx|markdown|rst|txt|html?|adoc)$/i.test(f);
const isManifest = (f) => /(^|\/)(package\.json|requirements[\w.-]*\.txt|pyproject\.toml|Pipfile|go\.mod|composer\.json|Gemfile|Cargo\.toml|mix\.exs|pom\.xml|build\.gradle(\.kts)?|[\w.-]+\.csproj)$/i.test(f);
const isComment = (line) => /^\s*(#|\/\/|\*|\/\*|<!--|--\s|;)/.test(line);
const sha = (s) => createHash("sha256").update(s).digest("hex");

const KEYVAR = /\b[A-Z0-9_]*RESEND[A-Z0-9_]*(?:KEY|TOKEN)\b/g;
const OTHERVAR = /\b[A-Z0-9_]*RESEND_[A-Z0-9_]+\b/g;
const newName = (n) => n.replace("RESEND", "ARRIVAMAIL");
const isKeyVar = (n) => !/WEBHOOK|SIGNING/.test(n);
const LITERAL = /\bre_[A-Za-z0-9]{6,}_?[A-Za-z0-9_]{10,}\b/;
const SDK = [
  ["node", /(?:from\s+|require\(\s*|import\(\s*|import\s+)["']resend["']/],
  ["python", /^\s*(?:import\s+(?:[\w.]+(?:\s+as\s+\w+)?\s*,\s*)*resend\b|from\s+resend(?:\.\w+)*\s+import\b)|import_module\(\s*["']resend["']|__import__\(\s*["']resend["']/],
  ["go", /github\.com\/resend\/resend-go/], ["php", /\bResend::client\(|\buse\s+Resend\\/],
  ["ruby", /require\s+["']resend["']|\bResend\.api_key\b/], ["java", /\bimport\s+com\.resend\./],
  ["rust", /\bresend_rs::/], ["dotnet", /\busing\s+Resend\s*;/], ["elixir", /\bResend\.(?:Emails|Client)\b/],
];
const HOWTO = {
  go: `Set RESEND_BASE_URL=${API}/ (the last slash matters) and put your ArrivaMail key where the Resend key is, in the same deploy.`,
  ruby: `Set RESEND_BASE_URL=${API}/ (the last slash matters) before the gem loads, and your ArrivaMail key in place of the Resend key, in the same deploy.`,
  php: `Set RESEND_BASE_URL=${API} and put your ArrivaMail key where the Resend key is, in the same deploy (resend-php 0.11 or newer).`,
  other: `Point this library at ${API} if it lets you set the address, or send with ArrivaMail's own library: https://arrivamail.com/docs`,
};

function walk(root) {
  const files = [], skipped = [];
  const go = (dir) => {
    let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { skipped.push([path.relative(root, dir) || ".", "could not be read"]); return; }
    for (const e of list) {
      const p = path.join(dir, e.name), rel = path.relative(root, p).split(path.sep).join("/");
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (!SKIP_DIR.test(e.name)) go(p); continue; }
      if (!e.isFile() || SKIP_FILE.test(rel)) continue;
      try {
        if (fs.statSync(p).size > MAX) { skipped.push([rel, "larger than 2 MB"]); continue; }
        const b = fs.readFileSync(p); if (b.includes(0)) continue;
        const s = b.toString("utf8"); if (!Buffer.from(s, "utf8").equals(b)) { if (/resend/i.test(s)) skipped.push([rel, "not UTF-8 text"]); continue; }
        if (/resend/i.test(s) || /(^|\/)(wrangler\.(jsonc?|toml)|vercel\.json|netlify\.toml|fly\.toml|render\.yaml|railway\.(json|toml)|Procfile)$/.test(rel)) files.push({ rel, s });
      } catch { skipped.push([rel, "could not be read"]); }
    }
  };
  go(root); files.sort((a, b) => a.rel < b.rel ? -1 : 1);
  return { files, skipped };
}

/** The lowest Resend library version the project allows, or null when it does not say. */
function nodeVersion(root, rel) {
  let d = path.dirname(path.join(root, rel));
  for (;;) {
    try { const v = JSON.parse(fs.readFileSync(path.join(d, "node_modules/resend/package.json"), "utf8")).version; if (v) return v; } catch { /* not installed here */ }
    try { const j = JSON.parse(fs.readFileSync(path.join(d, "package.json"), "utf8")); const v = j.dependencies?.resend ?? j.devDependencies?.resend; if (v) return (/\d+\.\d+(\.\d+)?/.exec(v) ?? [null])[0]; } catch { /* no manifest here */ }
    if (path.resolve(d) === path.resolve(root)) return null;
    const up = path.dirname(d); if (up === d) return null; d = up;
  }
}
const takesBaseUrl = (v) => { const [a, b] = v.split(".").map(Number); return a > 6 || (a === 6 && b >= 13); };

export function plan(root) {
  const { files, skipped } = walk(root);
  const items = []; // {file, line, kind, state: "change"|"you"|"mention", what, how}
  const info = new Map(), hosts = new Set();
  const add = (file, line, kind, state, what, how) => { items.push({ file, line, kind, state, what, ...(how ? { how } : {}) }); };

  for (const { rel, s } of files) {
    if (/(^|\/)wrangler\.(jsonc?|toml)$/.test(rel)) hosts.add("cloudflare");
    if (/(^|\/)vercel\.json$/.test(rel)) hosts.add("vercel");
    if (/(^|\/)netlify\.toml$/.test(rel)) hosts.add("netlify");
    if (/(^|\/)fly\.toml$/.test(rel)) hosts.add("fly");
    if (/(^|\/)Procfile$/.test(rel)) hosts.add("heroku");
    if (/^\.github\/workflows\//.test(rel) && /secrets\.[A-Z0-9_]*RESEND/.test(s)) hosts.add("github");
    if (/wrangler["']?\s+secret|secret put/.test(s) && /RESEND/.test(s)) hosts.add("cloudflare");
    if (!/resend/i.test(s)) continue;
    const f = { rel, s, env: isEnv(rel), doc: isDoc(rel), manifest: isManifest(rel), vars: new Set(), http: [], sdk: null, why: null };
    f.code = !f.env && !f.doc && !f.manifest;
    const lines = s.split("\n");
    lines.forEach((l, i) => {
      if (f.code && !isComment(l)) {
        if (/https?:\/\/api\.resend\.com/.test(l)) f.http.push(i);
        for (const [k, re] of SDK) if (!f.sdk && re.test(l)) f.sdk = { k, line: i };
      }
      if (!f.doc) for (const m of l.matchAll(KEYVAR)) if (isKeyVar(m[0])) f.vars.add(m[0]);
    });
    if (f.sdk?.k === "node" && /new\s+Resend\(\s*\)/.test(s)) f.vars.add("RESEND_API_KEY");
    f.sends = f.http.length > 0 || !!f.sdk;
    f.second = f.code && /api\.arrivamail\.com|\bARRIVAMAIL[A-Z0-9_]*KEY|\w*ARRIVAMAIL_(?:API_)?KEY\b/.test(s);
    info.set(rel, f);
  }

  // A library that already points at ArrivaMail is done: in code, or by its own address setting.
  const liveText = (f) => f.s.split("\n").filter((l) => !isComment(l)).join("\n");
  const byEnv = files.some((f) => !isDoc(f.rel) && !isExample(f.rel) && /^\s*(?:export\s+|-\s*)?["']?RESEND_(?:BASE|API)_URL["']?\s*[=:]\s*["']?https:\/\/api\.arrivamail\.com/m.test(f.s));
  const setups = { node: [/new\s+Resend\s*\(/g, /new\s+Resend\s*\((?:(?!new\s+Resend)[\s\S]){0,400}?baseUrl:\s*["'`]https:\/\/api\.arrivamail\.com/g], python: [/\bresend\.api_key\s*=(?!=)/g, /\bresend\.api_url\s*=\s*["']https:\/\/api\.arrivamail\.com/g] };
  const codes = [...info.values()].filter((f) => f.code), count = (re) => codes.reduce((n, f) => n + (liveText(f).match(re) ?? []).length, 0);
  for (const f of codes) if (f.sdk) { const u = setups[f.sdk.k]; if (byEnv || (u && count(u[0]) > 0 && count(u[1]) >= count(u[0]))) { f.sdk = null; f.sends = f.http.length > 0; } }

  // Which files cannot be changed safely, and why.
  const allVars = new Set([...info.values()].filter((f) => !f.doc).flatMap((f) => [...f.vars]));
  const inCode = new Set([...info.values()].filter((f) => f.code).flatMap((f) => [...f.vars]));
  for (const f of info.values()) {
    if (!f.code || !f.sends) continue;
    if (f.second) f.why = ["second_route", "This file already sends through ArrivaMail too, so Resend is a second route here. Remove the Resend part. If you only change its address, an email that fails could be sent twice."];
    else if (LITERAL.test(f.s)) f.why = ["key_in_code", "A Resend key is written in this file. Read an ArrivaMail key from a setting instead, and delete the old key in Resend."];
    else if (f.sdk && !["node", "python"].includes(f.sdk.k)) f.why = ["library", HOWTO[f.sdk.k] ?? HOWTO.other];
    else if (f.sdk?.k === "node") {
      const v = nodeVersion(root, f.rel), made = [...f.s.matchAll(/new\s+Resend\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)];
      if (made.some((m) => /,\s*\S/.test(m[1]))) f.why = ["library", `Resend is created with extra options here. Set baseUrl to ${API} and use your ArrivaMail key.`];
      else if (made.length && (!v || !takesBaseUrl(v))) f.why = ["library_version", `${v ? `The project uses resend ${v}` : "The resend version could not be read"}. Versions before 6.13 ignore a changed address without any error. Run: npm install resend@^6.13.0, then run this again.`];
      else if (!made.length && /new\s+Resend\(/.test(f.s)) f.why = ["library", `Set baseUrl to ${API} where Resend is created, and use your ArrivaMail key.`];
    }
  }
  // The Resend library is set up in one place and used in others. If a set-up cannot be read, every file of that language stays.
  const ONE_JS = /new\s+Resend\(((?:[^(),\n]|\([^(),\n]*\))*)\)/g, PY_SET = /^[ \t]*resend\.api_key[ \t]*=[ \t]*\S.*$/gm;
  const whole = (l) => { const c = l.replace(/#.*$/, "").trimEnd(); return !/[\\,(\[{=]$/.test(c) && (c.match(/[([{]/g) ?? []).length === (c.match(/[)\]}]/g) ?? []).length; };
  for (const k of ["node", "python"]) {
    const group = [...info.values()].filter((f) => f.code && f.sdk?.k === k); if (!group.length) continue;
    let set = 0, odd = null;
    for (const f of [...info.values()].filter((x) => x.code)) {
      const t = liveText(f);
      if (k === "node") { const all = (t.match(/new\s+Resend\s*\(/g) ?? []).length, ok = (t.match(ONE_JS) ?? []).length; if (all) { set += ok; if (all !== ok) odd ??= f; } if (/\bResend\s+as\s+\w|\bResend\s*:\s*\w+\s*[,}]/.test(t)) odd ??= f; }
      else { const all = (t.match(/\bresend\.api_key\s*=(?!=)/g) ?? []).length, ok = (t.match(PY_SET) ?? []).filter(whole).length; set += ok; if (all !== ok || /import\s+resend\s+as\s|from\s+resend\s+import\s+.*\bapi_key\b/.test(t)) odd ??= f; }
    }
    if (odd || !set) for (const f of group) f.why ??= ["library", odd ? `Resend is set up in ${odd.rel} in a way this tool does not change. There, set the address to ${API} and use your ArrivaMail key, in the same deploy.` : `Could not see where Resend is set up. Set the address to ${API} and use your ArrivaMail key, in the same deploy.`];
  }
  const anySend = [...info.values()].some((f) => f.code && f.sends && !f.why);
  if (anySend && !inCode.size) for (const f of info.values()) if (f.code && f.sends && !f.why) f.why = ["key_unknown", `The code does not read the key under a name with RESEND in it, so the new key cannot be given its own name. Change the address to ${API} and the key's value in the same deploy.`];
  // A name is changed everywhere or nowhere. A file that must stay keeps its names, and so does every file that shares them.
  // `X | secret put Y`: the two names on one line belong together.
  const linked = [...info.values()].filter((f) => f.code).map((f) => [...f.vars]).filter((v) => v.length > 1);
  const stuck = new Set();
  // Without an address that changes too, a new key would go to Resend. The same holds when the address or the mail server
  // sits in a settings file, or when a script sends by SMTP: the key name then stays for a person to change with it.
  const fixed = [...info.values()].find((f) => !f.doc && (/\bsmtp\.resend\.com\b/i.test(liveText(f)) || (f.env && /https?:\/\/api\.resend\.com/.test(liveText(f)))));
  if (fixed || ![...info.values()].some((f) => f.code && f.sends && !f.why)) for (const v of allVars) stuck.add(v);
  for (let again = true; again;) {
    again = false; const n = stuck.size;
    for (const f of info.values()) if (f.code && (f.why || (LITERAL.test(f.s) && f.vars.size))) for (const v of f.vars) stuck.add(v);
    for (const v of linked) if (v.some((x) => stuck.has(x))) for (const x of v) stuck.add(x);
    for (const f of info.values()) if (f.code && f.sends && !f.why && [...f.vars].some((v) => stuck.has(v))) { f.why = ["shared_key", "It may share its key with something that needs you, so both change together."]; again = true; }
    if (stuck.size !== n) again = true;
  }
  const renames = Object.fromEntries([...allVars].filter((v) => !stuck.has(v) && inCode.has(v)).map((v) => [v, newName(v)]));

  const edits = new Map();
  for (const f of info.values()) {
    const lines = f.s.split("\n"); let out = [...lines]; const ln = (i) => i + 1;
    if (f.why && f.sends) {
      const at = f.http.length ? f.http : [f.sdk.line];
      at.forEach((i, k) => add(f.rel, ln(i), "send", "you", f.http.length ? "Sends by Resend's address" : `Sends with the Resend library (${f.sdk.k})`, k ? undefined : f.why[1]));
    }
    lines.forEach((l, i) => {
      const comment = isComment(l) && !f.env;
      if (/\bsmtp\.resend\.com\b/i.test(l) && !comment && !f.doc) add(f.rel, ln(i), "smtp", "you", "Sends by Resend's mail server (SMTP)", "Change these together: server smtp.arrivamail.com, port 587 or 465, password = your ArrivaMail key.");
      if (f.env && !comment && /https?:\/\/api\.resend\.com/.test(l)) add(f.rel, ln(i), "send", "you", "Holds Resend's address", `Change it to ${API} together with the key.`);
      if (f.code && !comment && !f.why) {
        if (/https?:\/\/api\.resend\.com/.test(l)) { out[i] = out[i].replace(/https?:\/\/api\.resend\.com/g, API); add(f.rel, ln(i), "send", "change", "Sends by Resend's address"); }
        if (f.sdk?.k === "node" && /new\s+Resend\(/.test(l)) {
          out[i] = out[i].replace(/new\s+Resend\(\s*\)/g, `new Resend(process.env.${renames.RESEND_API_KEY ?? "ARRIVAMAIL_API_KEY"}, { baseUrl: "${API}" })`)
            .replace(/new\s+Resend\(((?:[^(),]|\([^()]*\))+)\)/g, `new Resend($1, { baseUrl: "${API}" })`);
          add(f.rel, ln(i), "send", "change", "Sends with the Resend library");
        }
        const py = f.sdk?.k === "python" && /^([ \t]*)resend\.api_key[ \t]*=[ \t]*\S/.exec(l);
        if (py) { const cr = l.endsWith("\r") ? "\r" : ""; out[i] += `\n${py[1]}resend.api_url = "${API}"${cr}`; add(f.rel, ln(i), "send", "change", "Sends with the Resend library"); }
      }
      if (!f.doc && (!f.env || isExample(f.rel))) {
        const names = [...new Set([...l.matchAll(KEYVAR)].map((m) => m[0]).filter(isKeyVar))];
        for (const v of names) {
          if (renames[v]) { out[i] = out[i].replace(new RegExp(`\\b${v}\\b`, "g"), renames[v]); if (!comment) add(f.rel, ln(i), "key", "change", `Key name ${v} becomes ${renames[v]}`); }
          else if (!comment && !f.why) add(f.rel, ln(i), "key", "you", `Uses the key ${v}`, "Rename it when you change the file that sends with it.");
        }
      }
      if (f.env && !isExample(f.rel)) for (const m of l.matchAll(/^\s*(?:export\s+)?([A-Z0-9_]*RESEND[A-Z0-9_]*(?:KEY|TOKEN))\s*=\s*\S/g)) if (isKeyVar(m[1])) add(f.rel, ln(i), "secret", renames[m[1]] ? "change" : "you", `Holds the Resend key ${m[1]}`, renames[m[1]] ? undefined : "Remove it when nothing uses it any more.");
      if (!f.doc && !comment && (/\b\w*RESEND\w*(WEBHOOK|SIGNING)\w*\b/.test(l) || /\bresend\.webhooks\.verify|webhooks\.verify\(/.test(l) && /resend/i.test(f.s))) add(f.rel, ln(i), "webhook", "you", "Receives Resend's notices (webhook)", "Add this address as a webhook in ArrivaMail and use the new signing secret. The notices have the same shape.");
      if (!f.doc && !comment && LITERAL.test(l) && !f.env) add(f.rel, ln(i), "key", "you", "A Resend key is written here (not shown)", "Move it to a setting and delete the old key in Resend.");
      if (f.code && !comment && /["'`]resend["'`]/.test(l) && !SDK[0][1].test(l) && !/api\.resend\.com/.test(l)) add(f.rel, ln(i), "logic", "you", "The code has its own route or label named \"resend\"", "Check what depends on it: backup order, counts, pauses.");
      if (f.code && !comment) { const o = [...l.matchAll(OTHERVAR)].map((m) => m[0]).filter((v) => !/(KEY|TOKEN)$/.test(v) && !/WEBHOOK|SIGNING/.test(v)); if (o.length) add(f.rel, ln(i), "logic", "you", `Resend setting ${[...new Set(o)].join(", ")}`, "A limit, address or date that belongs to Resend. Set it for ArrivaMail or remove it."); }
      if (/resend\._domainkey/.test(l)) add(f.rel, ln(i), "dns", "you", "A DNS record for Resend", "Remove it only after Resend is closed.");
      const say = f.doc ? l.replace(/<[^>]*>/g, " ") : l;
      if ((f.doc || comment || (f.code && /\bResend\b/.test(l.replace(/\b(?:new\s+Resend|Resend[.:(]|[{,]\s*Resend\b)/g, "")) && !SDK.some(([, re]) => re.test(l)))) && /\bResend\b(?!\s+(?:the|your|it|a|an|my|this|that|code|link|email|e-mail|message|otp|invite|invitation|confirmation|verification|again|now|to)\b)|resend\.com|RESEND_/i.test(say) && (/\bResend\b/.test(say) || /resend\.com|RESEND_/.test(say)) && !/^\s*\W*Resend\s+(code|link|email)/.test(say))
        add(f.rel, ln(i), "mention", "mention", f.doc ? "Names Resend in a page or document" : "Names Resend in a comment or text");
    });
    if (f.manifest) lines.forEach((l, i) => { if (/["']?\bresend(-go|-php|_rs)?\b["']?\s*(:|==|>=|~=|\^|$|=|\/v\d)/i.test(l)) add(f.rel, ln(i), "library", "mention", "Lists the Resend library. It can stay: it now talks to ArrivaMail"); });
    const s2 = out.join("\n"); if (s2 !== f.s) edits.set(f.rel, s2);
  }
  const envFiles = [...info.values()].filter((f) => f.env && !isExample(f.rel)).map((f) => ({ rel: f.rel, add: [...f.vars].filter((v) => renames[v]).map((v) => renames[v]) })).filter((e) => e.add.length);
  const order = { change: 0, you: 1, mention: 2 };
  items.sort((a, b) => order[a.state] - order[b.state] || (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  // Which names each host needs: Cloudflare the ones its worker reads or a script puts there, GitHub the ones a workflow reads.
  const code = [...info.values()].filter((f) => f.code), pick = (test) => [...new Set(code.flatMap((f) => [...f.vars].filter((v) => renames[v] && test(f, v))))].map((v) => renames[v]);
  const wdirs = files.filter((f) => /(^|\/)wrangler\.(jsonc?|toml)$/.test(f.rel)).map((f) => path.posix.dirname(f.rel));
  const under = (f) => wdirs.some((d) => d === "." || f.rel.startsWith(`${d}/`));
  const app = pick((f) => !/^\.github\//.test(f.rel) && /\.(m?[jt]sx?|cjs|py|rb|go|php|java|kt|rs|cs|ex|exs)$/.test(f.rel));
  const hostNames = Object.fromEntries([...hosts].map((h) => [h, h === "github" ? pick((f, v) => new RegExp(`secrets\\.${v}\\b`).test(f.s))
    : h === "cloudflare" ? pick((f, v) => new RegExp(`secret["',\\s]+put["',\\s]+${v}\\b`).test(f.s) || (under(f) && /\.(m?[jt]sx?|cjs|py)$/.test(f.rel) && new RegExp(`\\benv\\.${v}\\b`).test(f.s))) : app]));
  return { root, items, renames, edits, envFiles, hosts: [...hosts], hostNames, skipped };
}

function hostSteps(p) {
  const out = [];
  const cmd = { cloudflare: (n) => `npx wrangler secret put ${n}`, vercel: (n) => `npx vercel env add ${n} production`, netlify: (n) => `npx netlify env:set ${n} --secret`, fly: (n) => `fly secrets set ${n}=...`, heroku: (n) => `heroku config:set ${n}=...`, github: (n) => `gh secret set ${n}` };
  for (const h of p.hosts) for (const n of p.hostNames[h] ?? []) out.push(cmd[h](n));
  return [...new Set(out)];
}

const ignored = (root, rel) => spawnSync("git", ["-C", root, "check-ignore", "-q", rel]).status === 0;
const inGit = (root) => spawnSync("git", ["-C", root, "rev-parse", "--is-inside-work-tree"], { encoding: "utf8" }).stdout?.trim() === "true";

export function apply(p, key) {
  const dir = path.join(p.root, KEEP);
  if (fs.existsSync(path.join(dir, "manifest.json"))) throw new Error(`An earlier switch is still open in ${KEEP}. Run "arrivamail switch --undo" first, or delete that folder if you are happy with it.`);
  if (key !== undefined && !/^[\x21-\x7e]{12,}$/.test(key)) throw new Error("ARRIVAMAIL_API_KEY does not look like a key. Nothing was changed.");
  fs.mkdirSync(path.join(dir, "old"), { recursive: true }); fs.writeFileSync(path.join(dir, ".gitignore"), "*\n");
  const man = { at: new Date().toISOString(), files: {}, env: {} };
  const save = () => fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(man, null, 1));
  for (const [rel, s] of p.edits) {
    const f = path.join(p.root, rel), old = fs.readFileSync(f), keep = path.join(dir, "old", rel);
    fs.mkdirSync(path.dirname(keep), { recursive: true }); fs.writeFileSync(keep, old, { mode: 0o600 });
    man.files[rel] = { before: sha(old), after: sha(s) }; save(); fs.writeFileSync(f, s);
  }
  const envDone = [], envTodo = [], git = inGit(p.root);
  for (const e of p.envFiles) {
    const f = path.join(p.root, e.rel), s = fs.readFileSync(f, "utf8");
    const names = e.add.filter((n) => !new RegExp(`^\\s*(?:export\\s+)?${n}\\s*=`, "m").test(s)); if (!names.length) continue;
    // A real key goes only into a file that git does not track.
    if (!key || (git && !ignored(p.root, e.rel))) { envTodo.push({ file: e.rel, names, tracked: !!key }); continue; }
    const exp = /^\s*export\s+/m.test(s) ? "export " : "", added = `${s.endsWith("\n") || !s ? "" : "\n"}${names.map((n) => `${exp}${n}=${key}`).join("\n")}\n`;
    man.env[e.rel] = names; save(); fs.appendFileSync(f, added); envDone.push({ file: e.rel, names });
  }
  save(); return { changed: [...p.edits.keys()], envDone, envTodo };
}

export function undo(root) {
  const dir = path.join(root, KEEP); let man; try { man = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")); } catch { throw new Error("There is no switch to undo here."); }
  const back = [], left = [];
  for (const [rel, h] of Object.entries(man.files)) {
    const f = path.join(root, rel); let now = null; try { now = sha(fs.readFileSync(f)); } catch { /* removed since */ }
    if (now === h.before) continue;
    if (now !== h.after) { left.push(rel); continue; }
    fs.writeFileSync(f, fs.readFileSync(path.join(dir, "old", rel))); back.push(rel);
  }
  for (const [rel, names] of Object.entries(man.env)) {
    try { const f = path.join(root, rel), s = fs.readFileSync(f, "utf8"); fs.writeFileSync(f, s.split("\n").filter((l) => !names.some((n) => new RegExp(`^\\s*(?:export\\s+)?${n}\\s*=`).test(l))).join("\n")); back.push(rel); } catch { left.push(rel); }
  }
  if (!left.length) fs.rmSync(dir, { recursive: true, force: true });
  return { back, left };
}

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export function text(p, done) {
  const by = (s) => p.items.filter((i) => i.state === s), o = [], c = by("change"), y = by("you"), m = by("mention");
  const list = (l) => {
    for (const file of new Set(l.map((i) => i.file))) {
      o.push(`  ${file}`); const g = new Map();
      for (const i of l.filter((x) => x.file === file)) { const k = i.kind === "logic" && /^Resend setting/.test(i.what) ? "set" : i.what, e = g.get(k) ?? { what: i.what, lines: new Set(), how: i.how, names: new Set() }; e.lines.add(i.line); e.how ??= i.how; if (k === "set") i.what.slice(15).split(", ").forEach((n) => e.names.add(n)); g.set(k, e); }
      for (const [k, e] of g) { const n = [...e.lines]; o.push(`    ${k === "set" ? `Resend setting${e.names.size > 1 ? "s" : ""} ${[...e.names].join(", ")}` : e.what} (line${n.length > 1 ? "s" : ""} ${n.slice(0, 8).join(", ")}${n.length > 8 ? ", ..." : ""})`); if (e.how) o.push(`      -> ${e.how}`); }
    }
  };
  if (!p.items.length) { o.push("Nothing here uses Resend."); }
  else {
    o.push(`Found ${plural(c.length + y.length, "place")} that use${c.length + y.length === 1 ? "s" : ""} Resend, in ${plural(new Set([...c, ...y].map((i) => i.file)).size, "file")}.`, "");
    if (c.length) { o.push(done ? "Changed" : "Can be changed for you"); list(c); o.push(""); }
    if (y.length) { o.push("Needs you (or your AI agent)"); list(y); o.push(""); }
    if (m.length) { o.push(`Only names Resend, still works: ${[...new Set(m.map((i) => i.file))].slice(0, 12).join(", ")}${new Set(m.map((i) => i.file)).size > 12 ? " and more" : ""}`); if (m.some((i) => /privacy|terms|legal|subprocessor/i.test(i.file))) o.push("  One of these is a privacy or legal page. Update the provider's name there."); o.push(""); }
    const steps = hostSteps(p);
    if (Object.keys(p.renames).length) {
      o.push("Before you deploy, add your ArrivaMail key where the app runs. Keep the old key there until the switch is done.");
      if (steps.length) for (const s of steps) o.push(`  ${s}`); else for (const n of Object.values(p.renames)) o.push(`  ${n} = your ArrivaMail key`);
      o.push("");
    }
  }
  if (p.skipped.length) o.push(`Not read: ${p.skipped.slice(0, 8).map(([f, w]) => `${f} (${w})`).join(", ")}${p.skipped.length > 8 ? ` and ${p.skipped.length - 8} more` : ""}`, "");
  if (done) {
    for (const e of done.envDone) o.push(`Added ${e.names.join(", ")} to ${e.file}.`);
    for (const e of done.envTodo) o.push(`Add ${e.names.join(", ")} to ${e.file}${e.tracked ? " yourself: git tracks this file, so the key was not written there" : ""}.`);
    o.push("Test the app, then deploy. To go back: npx arrivamail switch --undo");
  } else if (c.length) o.push("Nothing was changed. To make the changes: npx arrivamail switch --apply");
  o.push("This looked at this folder only. Other projects, servers and scheduled jobs may use Resend too.");
  return o.join("\n");
}

const HELP = `Usage: npx arrivamail switch [folder] [option]

  (no option)  show every place that uses Resend; changes nothing
  --apply      make the changes. Set ARRIVAMAIL_API_KEY first to have it added to your .env file
  --undo       put everything back
  --check      exit with 1 while anything still sends through Resend (for CI)
  --json       the result as JSON, for an AI agent or a script

It runs on this computer only and never prints a key.`;

export function main(argv, out = console.log, env = process.env) {
  const known = ["--apply", "--undo", "--check", "--json", "--help", "-h"], a = argv[0] === "switch" ? argv.slice(1) : argv;
  const flags = a.filter((x) => x.startsWith("-")), bad = flags.find((f) => !known.includes(f)), has = (f) => flags.includes(f);
  if (argv[0] !== "switch" || bad || has("--help") || has("-h")) { if (bad) out(`Unknown option: ${bad}\n`); out(HELP); return argv.length && (bad || argv[0] !== "switch") && !/^(-h|--help)$/.test(argv[0]) ? 2 : 0; }
  const root = path.resolve(a.find((x) => !x.startsWith("-")) ?? ".");
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) { out(`No such folder: ${root}`); return 2; }
  try {
    if (has("--undo")) { const r = undo(root); out(has("--json") ? JSON.stringify(r) : `Put back: ${r.back.join(", ") || "nothing"}${r.left.length ? `\nChanged since, so left alone: ${r.left.join(", ")}. The originals are in ${KEEP}/old.` : ""}`); return r.left.length ? 1 : 0; }
    const p = plan(root); let done;
    if (has("--apply")) { if (p.edits.size || p.envFiles.length) done = apply(p, env.ARRIVAMAIL_API_KEY || undefined); }
    const open = p.items.filter((i) => i.state === "you" || (i.state === "change" && !done));
    if (has("--json")) out(JSON.stringify({ items: p.items, new_key_names: p.renames, set_before_deploy: hostSteps(p), not_read: p.skipped.map(([file, why]) => ({ file, why })), changed: done?.changed ?? [], env_added: done?.envDone ?? [], env_to_add: done?.envTodo ?? [], still_open: open.length }, null, 1));
    else out(text(p, done));
    return has("--check") && open.some((i) => i.kind === "send" || i.kind === "smtp") ? 1 : 0;
  } catch (e) { out(e.message); return 2; }
}

const self = (() => { try { return fs.realpathSync(process.argv[1] ?? "") === fs.realpathSync(new URL(import.meta.url)); } catch { return false; } })();
if (self) process.exitCode = main(process.argv.slice(2));
