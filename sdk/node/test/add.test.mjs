// npx arrivamail add: the awkward cases. A stand-in answers for ArrivaMail, so no account is opened.
import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import fs from "node:fs"; import http from "node:http"; import os from "node:os"; import path from "node:path";
import { after, before, test } from "node:test";
const CLI = new URL("../cli.mjs", import.meta.url).pathname;
let server, base; const calls = [];
before(async () => {
  server = http.createServer(async (q, r) => {
    let b = ""; for await (const c of q) b += c; calls.push(`${q.method} ${q.url}`);
    const j = (s, o) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
    if (q.url.endsWith("/provision")) return j(201, { api_key: "secret_key_1", inbox: { id: "inb_1", address: "new@agents.example" }, claim_url: "https://example.com/c" });
    if (q.url === "/v1/inboxes") return j(200, { data: [{ id: "inb_9", address: "mine@agents.example" }] });
    j(202, { id: "msg_1", status: "delivered" });
  }).listen(0, "127.0.0.1"); await new Promise((r) => server.once("listening", r)); base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
function app(files, git = true) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "add-"));
  for (const [f, s] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), typeof s === "string" ? s : JSON.stringify(s)); }
  if (git) { spawnSync("git", ["init", "-q"], { cwd: d }); spawnSync("git", ["add", "-A"], { cwd: d }); spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"], { cwd: d }); }
  return d;
}
const run = (d, ...a) => new Promise((ok) => { let out = ""; const p = spawn(process.execPath, [CLI, "add", ...a], { cwd: d, env: { ...process.env, ARRIVAMAIL_BASE_URL: run.base ?? base } }); p.stdout.on("data", (x) => (out += x)); p.stderr.on("data", (x) => (out += x)); p.on("close", (code) => ok({ code, out })); });
const status = (d) => spawnSync("git", ["status", "--short"], { cwd: d, encoding: "utf8" }).stdout;
const next = (v = "16.5.3", more = {}) => ({ dependencies: { next: v, ...more } });
const basic = { "package.json": next(), "tsconfig.json": "{}", "app/layout.tsx": "x", ".gitignore": "node_modules\n" };

test("without --apply it only shows the plan: no network, no files", async () => {
  const d = app(basic); calls.length = 0; const r = await run(d);
  assert.equal(r.code, 0); assert.match(r.out, /app\/arrivamail\/page\.tsx/); assert.match(r.out, /Nothing was changed/); assert.equal(status(d), ""); assert.deepEqual(calls, []);
});
test("adds, keeps the key out of git and off the screen, and undoes cleanly", async () => {
  const d = app(basic), r = await run(d, "--apply");
  assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /secret_key_1/);
  assert.match(fs.readFileSync(path.join(d, ".env.local"), "utf8"), /ARRIVAMAIL_API_KEY=secret_key_1/);
  assert.doesNotMatch(status(d), /\.env\.local|arrivamail-add/);
  assert.match((await run(d, "--apply")).out, /already added/);
  await run(d, "--undo"); assert.equal(status(d), ""); assert.ok(!fs.existsSync(path.join(d, ".env.local")));
});
test("uses an account and settings that are already there, and undo keeps them", async () => {
  const env = "OTHER=1\nARRIVAMAIL_API_KEY=mine_key_22222", d = app({ ...basic, ".gitignore": ".env*\n" }); fs.writeFileSync(path.join(d, ".env.local"), env);
  calls.length = 0; const r = await run(d, "--apply"); assert.equal(r.code, 0, r.out); assert.ok(!calls.some((c) => c.includes("provision")));
  const s = fs.readFileSync(path.join(d, ".env.local"), "utf8"); assert.match(s, /FROM=mine@agents\.example/); assert.equal(s.match(/API_KEY=/g).length, 1);
  await run(d, "--undo"); assert.equal(fs.readFileSync(path.join(d, ".env.local"), "utf8").trim(), env);
});
test("undo leaves a file you changed", async () => {
  const d = app(basic); await run(d, "--apply"); const f = path.join(d, "lib/arrivamail/emails.ts"); fs.appendFileSync(f, "// mine\n");
  assert.match((await run(d, "--undo")).out, /You changed these.*emails\.ts/); assert.ok(fs.existsSync(f));
});
test("when ArrivaMail cannot be reached, nothing changes", async () => {
  const d = app(basic); run.base = "http://127.0.0.1:9"; const r = await run(d, "--apply"); run.base = null;
  assert.equal(r.code, 2); assert.match(r.out, /Nothing was changed/); assert.equal(status(d), ""); assert.ok(!fs.existsSync(path.join(d, ".arrivamail-add")));
});
test("stops before touching a settings file that git tracks, or folders you already have", async () => {
  const a = app({ ...basic, ".env.local": "A=1\n" }); calls.length = 0; assert.match((await run(a, "--apply")).out, /git tracks \.env\.local/); assert.equal(status(a), ""); assert.deepEqual(calls, []);
  const b = app({ ...basic, "lib/arrivamail/x.ts": "1" }); assert.match((await run(b, "--apply")).out, /already has lib\/arrivamail/); assert.equal(status(b), "");
});
test("finds the app in a workspace, and asks when there are two", async () => {
  const one = app({ "package.json": {}, "apps/web/package.json": next(), "apps/web/src/app/layout.js": "x", "apps/api/package.json": {} });
  const r = await run(one, "--apply"); assert.equal(r.code, 0, r.out); assert.ok(fs.existsSync(path.join(one, "apps/web/src/app/arrivamail/page.jsx"))); assert.ok(!fs.existsSync(path.join(one, "apps/web/src/app/arrivamail/layout.jsx")));
  assert.doesNotMatch(status(one), /env\.local/); await run(one, "--undo"); assert.equal(status(one), "");
  const two = app({ "package.json": {}, "apps/a/package.json": next(), "apps/b/package.json": next() }); assert.match((await run(two)).out, /add apps\/a\n.*add apps\/b/);
});
test("Stripe: adds a receipt webhook, but not beside one you have", async () => {
  const d = app({ ...basic, "package.json": next("16.0.0", { stripe: "^20" }) }); assert.match((await run(d)).out, /api\/arrivamail\/stripe\/route\.ts/);
  const e = app({ ...basic, "package.json": next("16.0.0", { stripe: "^20" }), "app/api/hook/route.ts": "stripe.webhooks.constructEvent()" });
  const r = await run(e, "--apply"); assert.doesNotMatch(r.out, /arrivamail\/stripe/); assert.match(r.out, /in app\/api\/hook\/route\.ts, call sendReceipt/);
});
test("says so when it cannot help, and points at the place a user is saved", async () => {
  assert.match((await run(app({ "package.json": {} }))).out, /does not use Next\.js/);
  assert.match((await run(app({ ...basic, "package.json": next("^14.2.0") }))).out, /uses Next\.js 14/);
  assert.match((await run(app({ ...basic, "next.config.mjs": "export default {\n  output: 'export',\n}" }))).out, /plain files/);
  const d = app({ ...basic, "app/join.ts": "import x from 'x';\nexport async function join() {\n  await prisma.user.create({});\n}" });
  assert.match((await run(d, "--apply")).out, /looks like the place: app\/join\.ts:3/);
});
