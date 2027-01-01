import "server-only";
import { createHash } from "node:crypto";
import { sendEmail } from "./client";

// Your app's emails. Change the words here, and add new ones the same way.
//   await sendWelcome("ada@example.com");

const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Content = { subject: string; title: string; lines: string[]; button?: { label: string; url: string }; note?: string };

async function send(to: string, { subject, title, lines, button, note }: Content, idempotencyKey: string) {
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#fff;color:#1a2332;font:16px/1.5 Helvetica,Arial,sans-serif">
<div style="max-width:480px;margin:0 auto;padding:24px">
<h1 style="font-size:24px;margin:0 0 12px">${escape(title)}</h1>
${lines.map((l) => `<p style="margin:0 0 14px">${escape(l)}</p>`).join("\n")}
${button ? `<p style="margin:20px 0"><a href="${escape(button.url)}" style="display:inline-block;background:#0b5cad;color:#fff;padding:12px 18px;border-radius:6px;font-weight:600;text-decoration:none">${escape(button.label)}</a></p>` : ""}
${note ? `<p style="margin:20px 0 0;color:#54687e;font-size:13px">${escape(note)}</p>` : ""}
</div></body></html>`;
  const text = [title, ...lines, ...(button ? [`${button.label}: ${button.url}`] : []), ...(note ? [note] : [])].join("\n\n");
  const sent = await sendEmail({ to, subject, html, text }, idempotencyKey);
  if (sent.status === "pending_approval") console.warn(`Email ${sent.id} is waiting for your approval in ArrivaMail.`);
  return sent;
}

/** Call this after you save a new user. */
export const sendWelcome = (to: string) =>
  send(to, {
    subject: "Welcome!", title: "Welcome!", lines: ["Thanks for signing up. Reply to this email and we will read it."],
  }, `welcome/${hash(to.toLowerCase())}`);

/** Call this when an order is paid. */
export const sendReceipt = (to: string, order: { id: string; total: string }) =>
  send(to, {
    subject: `Your receipt (order ${order.id.slice(-8)})`, title: "Thank you for your order",
    lines: [`Total paid: ${order.total}`, "Questions? Reply to this email and we will help."], note: `Order ${order.id}`,
  }, `receipt/${order.id}`);

/** Call this from your sign-in system, with the one-time link it made. */
export const sendPasswordReset = (to: string, url: string) =>
  send(to, {
    subject: "Reset your password", title: "Reset your password", lines: ["Use this button to choose a new password."],
    button: { label: "Reset password", url }, note: "If you did not ask for this, ignore this email. Your password stays the same.",
  }, `reset/${hash(url)}`);
