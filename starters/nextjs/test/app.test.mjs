// Runs the built app against a stand-in for ArrivaMail. Sends no real email.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import Stripe from "stripe";

const PORT = 3987, WHSEC = "whsec_local_test", base = `http://127.0.0.1:${PORT}`;
const calls = [];
let failures = 0, app, api, log = "";

before(async () => {
  api = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    calls.push({ path: req.url, auth: req.headers.authorization, key: req.headers["idempotency-key"], ...JSON.parse(body) });
    const fail = failures-- > 0;
    res.writeHead(fail ? 503 : 202, { "content-type": "application/json" });
    res.end(JSON.stringify(fail ? { error: { code: "unavailable", message: "down" } } : { id: "msg_1", status: "queued" }));
  }).listen(0, "127.0.0.1");
  await new Promise((r) => api.once("listening", r));
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", PORT], {
    env: { ...process.env, ARRIVAMAIL_API_KEY: "local", ARRIVAMAIL_BASE_URL: `http://127.0.0.1:${api.address().port}`,
      ARRIVAMAIL_FROM: "hello@example.com", STRIPE_WEBHOOK_SECRET: WHSEC },
  });
  app.stdout.on("data", (d) => (log += d)); app.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`The app did not start:\n${log}`);
});
after(() => { app?.kill(); api?.close(); });
const reset = (n = 0) => { calls.length = 0; failures = n; };

// Submits the form as a browser does with JavaScript off.
async function signUp(email, ip) {
  const html = await (await fetch(base)).text();
  const form = new FormData();
  for (const [tag] of html.matchAll(/<input type="hidden"[^>]*>/g)) {
    const attr = (n) => (tag.match(new RegExp(`${n}="([^"]*)"`))?.[1] ?? "").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
    form.append(attr("name"), attr("value"));
  }
  form.append("email", email);
  const res = await fetch(base, { method: "POST", body: form, headers: { origin: base, "x-forwarded-for": ip } });
  return (await res.text()).match(/role="status"[^>]*>([^<]*)</)?.[1];
}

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
  assert.match(await signUp("a@b.com,c@d.com", "3.3.3.3"), /valid email/);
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
