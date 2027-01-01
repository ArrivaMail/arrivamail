// Opens a free ArrivaMail account and saves its settings in .env.local.
// "npm run dev" runs this by itself the first time.
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
const first = process.argv.includes("--first-run");
if (first && (existsSync(".env.local") || process.env.ARRIVAMAIL_API_KEY)) process.exit(0);
if (existsSync(".env.local")) { console.log(".env.local already exists, so nothing was changed."); process.exit(0); }
const res = await fetch("https://api.arrivamail.com/v1/sandbox/provision", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source: "starter-nextjs" }),
});
const body = await res.json();
if (!res.ok) { console.error(body.error?.message, body.error?.next_action); process.exit(1); }
const password = randomBytes(12).toString("base64url");
writeFileSync(".env.local", `ARRIVAMAIL_API_KEY=${body.api_key}
ARRIVAMAIL_INBOX_ID=${body.inbox.id}
ARRIVAMAIL_FROM=${body.inbox.address}
ARRIVAMAIL_CLAIM_URL=${body.claim_url}
INBOX_PASSWORD=${password}
STRIPE_WEBHOOK_SECRET=
`, { mode: 0o600 });
console.log(`We opened a free ArrivaMail account for this app.
Your email address: ${body.inbox.address}
Your settings are saved in .env.local. Keep that file private.

Keep the account and allow sending to new people (free, no card):
${body.claim_url}

Next: open http://localhost:3000/inbox and try the practice customer.`);
