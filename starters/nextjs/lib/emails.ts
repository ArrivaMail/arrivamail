import "server-only";
import { createHash } from "node:crypto";
import { createElement, type ReactElement } from "react";
import { render, toPlainText } from "react-email";
import PasswordReset from "../emails/password-reset";
import Receipt from "../emails/receipt";
import Welcome from "../emails/welcome";
import { sendEmail } from "./arrivamail";

const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);

async function send(to: string, subject: string, template: ReactElement, idempotencyKey: string) {
  const html = await render(template);
  const sent = await sendEmail({ to, subject, html, text: toPlainText(html) }, idempotencyKey);
  if (sent.status === "pending_approval") console.warn(`Email ${sent.id} is waiting for your approval in ArrivaMail.`);
  return sent;
}

export const sendWelcome = (to: string) =>
  send(to, "Welcome!", createElement(Welcome), `welcome/${hash(to)}`);

export const sendReceipt = (to: string, order: { id: string; total: string }) =>
  send(to, `Your receipt (order ${order.id.slice(-8)})`, createElement(Receipt, order), `receipt/${order.id}`);

/** The welcome email as a page, to show beside the sign-up form. */
export const welcomePreview = () => render(createElement(Welcome));

/** Call this from your sign-in system, with the one-time link it made. */
export const sendPasswordReset = (to: string, url: string) =>
  send(to, "Reset your password", createElement(PasswordReset, { url }), `reset/${hash(url)}`);
