// Opens a free ArrivaMail account and saves its key in .env.local.
import { existsSync, writeFileSync } from "node:fs";
if (existsSync(".env.local")) { console.log(".env.local already exists, so nothing was changed."); process.exit(0); }
const res = await fetch("https://api.arrivamail.com/v1/sandbox/provision", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source: "starter-nextjs" }),
});
const body = await res.json();
if (!res.ok) { console.error(body.error?.message, body.error?.next_action); process.exit(1); }
writeFileSync(".env.local", `ARRIVAMAIL_API_KEY=${body.api_key}\nARRIVAMAIL_INBOX_ID=${body.inbox.id}\nARRIVAMAIL_FROM=${body.inbox.address}\nSTRIPE_WEBHOOK_SECRET=\n`, { mode: 0o600 });
console.log(`Your email address: ${body.inbox.address}
Your key is saved in .env.local. Keep that file private.

Keep the account and allow sending to new people (free, no card):
${body.claim_url}

Next: npm run dev`);
