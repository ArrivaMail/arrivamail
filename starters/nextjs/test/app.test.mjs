// Runs the built app against a stand-in for ArrivaMail. Sends no real email.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import Stripe from "stripe";

const PORT = 3987, WHSEC = "whsec_local_test", base = `http://127.0.0.1:${PORT}`;
const MAIL = [
  { id: "msg_a", thread_id: "thr_1", direction: "outbound", status: "delivered", subject: "Your receipt (order 1)", snippet: "Total paid", from: { address: "hello@example.com" }, to: ["ada@example.com"], received_at: "2027-01-01T10:00:00Z", read_at: "x", text: "Total paid: $19.95" },
  { id: "msg_b", thread_id: "thr_1", direction: "inbound", status: "received", subject: "Re: Your receipt (order 1)", snippet: "Hi", from: { address: "ada@example.com", name: "Ada" }, to: ["hello@example.com"], received_at: "2027-01-01T11:00:00Z", read_at: null,
    text: "<script>alert(1)</script> Can you help?\n\nOn Fri, Jan 1, 2027, Shop wrote:\n> Total paid" },
  { id: "msg_c", thread_id: "thr_2", direction: "outbound", status: "delivered", subject: "Welcome!", snippet: "x", from: { address: "hello@example.com" }, to: ["bo@example.com"], received_at: "2027-01-01T12:00:00Z", read_at: "x" },
];
const calls = [], reads = [];
let failures = 0, app, api, log = "";

before(async () => {
  api = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    if (req.method === "GET") {
      reads.push(req.url);
      const one = MAIL.find((m) => req.url === `/v1/messages/${m.id}`);
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(one ?? (req.url.startsWith("/v1/threads/") ? { messages: MAIL.slice(0, 2) } : { data: MAIL })));
    }
    calls.push({ path: req.url, auth: req.headers.authorization, key: req.headers["idempotency-key"], ...JSON.parse(body) });
    const fail = failures-- > 0;
    res.writeHead(fail ? 503 : 202, { "content-type": "application/json" });
    res.end(JSON.stringify(fail ? { error: { code: "unavailable", message: "down" } } : { id: "msg_1", status: "queued" }));
  }).listen(0, "127.0.0.1");
  await new Promise((r) => api.once("listening", r));
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", PORT], {
    env: { ...process.env, ARRIVAMAIL_API_KEY: "local", ARRIVAMAIL_BASE_URL: `http://127.0.0.1:${api.address().port}`,
      ARRIVAMAIL_FROM: "hello@example.com", ARRIVAMAIL_INBOX_ID: "inb_1", INBOX_PASSWORD: "secret", STRIPE_WEBHOOK_SECRET: WHSEC },
  });
  app.stdout.on("data", (d) => (log += d)); app.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`The app did not start:\n${log}`);
});
after(() => { app?.kill(); api?.close(); });
const reset = (n = 0) => { calls.length = 0; reads.length = 0; failures = n; };

// Submits a page's form as a browser does with JavaScript off.
async function submit(path, fields, headers = {}, page = path) {
  const html = await (await fetch(base + page, { headers })).text();
  return post(path, hidden(html), fields, headers);
}
const clean = (v) => v.replaceAll("&quot;", '"').replaceAll("&amp;", "&");
const hidden = (html) => [...html.matchAll(/<input type="hidden"[^>]*>/g)].map(([tag]) =>
  ["name", "value"].map((n) => clean(tag.match(new RegExp(`${n}="([^"]*)"`))?.[1] ?? "")));
async function post(path, hiddenFields, fields, headers = {}) {
  const form = new FormData();
  for (const [k, v] of [...hiddenFields, ...Object.entries(fields)]) form.append(k, v);
  const res = await fetch(base + path, { method: "POST", body: form, headers: { origin: base, ...headers } });
  return { status: res.status, text: (await res.text()).match(/role="status"[^>]*>([^<]*)</)?.[1] };
}
const signUp = async (email, ip) => (await submit("/", { email }, { "x-forwarded-for": ip })).text;

test("sign-up sends the welcome template, with one key per person", async () => {
  reset();
  assert.match(await signUp("Ada@Example.com", "1.1.1.1"), /on its way/);
  await signUp("ada@example.com", "1.1.1.1");
  const [a, b] = calls;
  assert.equal(a.path, "/v1/messages/send");
  assert.equal(a.auth, "Bearer local");
  assert.deepEqual([a.from, a.to], ["hello@example.com", ["ada@example.com"]]);
  assert.match(a.html, /<h1[^>]*>Welcome!/);
  assert.match(a.text, /Thanks for signing up/);
  assert.match(a.key, /^welcome\//);
  // ArrivaMail sends once only if both the key and the content repeat exactly.
  assert.deepEqual(a, b);
});

test("a short outage is retried with the same key, a longer one is reported", async () => {
  reset(1);
  assert.match(await signUp("bo@example.com", "2.2.2.2"), /on its way/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].key, calls[1].key);
  reset(2);
  assert.match(await signUp("bo@example.com", "2.2.2.2"), /could not send/);
});

test("bad addresses are refused and sign-ups are limited", async () => {
  reset();
  assert.match(await signUp("a@b.com,c@d.com", "3.3.3.3"), /email address like/);
  assert.equal(calls.length, 0);
  for (let i = 0; i < 5; i++) await signUp(`x${i}@example.com`, "3.3.3.3");
  assert.match(await signUp("x9@example.com", "3.3.3.3"), /Too many/);
  assert.equal(calls.length, 5);
});

function stripe(session, secret = WHSEC) {
  const payload = JSON.stringify({ id: "evt_1", object: "event", type: "checkout.session.completed", data: { object: session } });
  return fetch(`${base}/api/stripe/webhook`, { method: "POST", body: payload,
    headers: { "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload, secret }) } });
}
const order = { id: "cs_1", payment_status: "paid", amount_total: 1995, currency: "usd", customer_details: { email: "ada@example.com" } };

test("a paid order sends a receipt; unpaid and forged ones do not", async () => {
  reset();
  assert.equal((await stripe(order)).status, 200);
  assert.match(calls[0].text, /\$19\.95/);
  assert.equal(calls[0].key, "receipt/cs_1");
  await stripe({ ...order, id: "cs_2", amount_total: 500, currency: "jpy" });
  assert.match(calls[1].text, /¥500(?!\d|\.)/);
  assert.equal((await stripe({ ...order, payment_status: "unpaid" })).status, 200);
  assert.equal((await stripe(order, "whsec_wrong")).status, 400);
  assert.equal(calls.length, 2);
  reset(2);
  assert.equal((await stripe(order)).status, 500);
});

const owner = { authorization: `Basic ${Buffer.from("me:secret").toString("base64")}` };

test("the inbox needs the password, and nothing is read without it", async () => {
  reset();
  for (const path of ["/inbox", "/inbox/thr_1"]) {
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await fetch(base + path, { headers: { authorization: `Basic ${btoa("me:wrong")}` } })).status, 401);
  }
  assert.deepEqual(reads, []);
  const html = await (await fetch(`${base}/inbox`, { headers: owner })).text();
  assert.match(html, /Ada/);
  assert.match(html, /New/);
  assert.doesNotMatch(html, /Welcome!|practice customer/); // only conversations customers joined
});

test("a conversation shows email as text and sends your reply to the customer's email", async () => {
  reset();
  const html = await (await fetch(`${base}/inbox/thr_1`, { headers: owner })).text();
  assert.match(html, /&lt;script&gt;alert\(1\)/);
  assert.doesNotMatch(html, /<script>alert\(1\)/);
  assert.match(html, /<details><summary>Earlier emails/);
  assert.equal((await submit("/inbox/thr_1", { text: "Of course." }, owner)).text, "Reply sent.");
  assert.equal(calls[0].path, "/v1/messages/msg_b/reply");
  assert.equal(calls[0].text, "Of course.");
  await submit("/inbox/thr_1", { text: "Of course." }, owner);
  assert.equal(calls[0].key, calls[1].key);
});

test("a stranger cannot send a reply, even through another page", async () => {
  const fields = hidden(await (await fetch(`${base}/inbox/thr_1`, { headers: owner })).text());
  reset();
  for (const path of ["/", "/inbox/thr_1"]) await post(path, fields, { text: "Not me" });
  assert.equal(calls.length, 0);
});

test("the demo is open to everyone, and never reads or sends email", async () => {
  reset();
  const at = `http://127.0.0.1:${PORT + 1}`;
  const show = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", PORT + 1], {
    stdio: "ignore", env: { ...process.env, ARRIVAMAIL_DEMO: "1", ARRIVAMAIL_API_KEY: "local", ARRIVAMAIL_BASE_URL: `http://127.0.0.1:${api.address().port}` },
  });
  try {
    for (let i = 0; i < 100 && !(await fetch(at).catch(() => null))?.ok; i++) await new Promise((r) => setTimeout(r, 200));
    const answer = async (path, fields) => {
      const html = await (await fetch(at + path)).text();
      assert.match(html, /No email is sent/);
      const form = new FormData();
      for (const [k, v] of [...hidden(html), ...Object.entries(fields)]) form.append(k, v);
      const res = await fetch(at + path, { method: "POST", body: form, headers: { origin: at } });
      return (await res.text()).match(/role="status"[^>]*>([^<]*)</)?.[1];
    };
    assert.match(await (await fetch(`${at}/inbox`)).text(), /Ada Park/);
    assert.match(await answer("/", { email: "ada@example.com" }), /no email was sent/);
    assert.match(await answer("/inbox/thr_a", { text: "Of course." }), /was not sent/);
    assert.equal((await fetch(`${at}/inbox/thr_zzz`)).status, 404);
    assert.deepEqual([calls, reads], [[], []]);
  } finally { show.kill(); }
});
