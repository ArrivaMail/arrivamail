import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Your customers' emails are private. On your computer the inbox is open to you.
// On a live site it asks for ARRIVAMAIL_INBOX_PASSWORD, and stays closed if that is not set.
const COOKIE = "arrivamail_inbox", DAYS = 30;
const password = () => process.env.ARRIVAMAIL_INBOX_PASSWORD || null;
const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const inboxReady = () => process.env.NODE_ENV === "development" || password() !== null;

export async function isOwner(): Promise<boolean> {
  if (process.env.NODE_ENV === "development") return true;
  const secret = password();
  const [until = "", mark = ""] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  return !!secret && Number(until) > Date.now() && same(mark, sign(secret, `inbox ${until}`));
}

/** Checks the password and remembers this browser for 30 days. */
export async function signInOwner(given: string): Promise<boolean> {
  const secret = password();
  if (!secret || !same(sign("compare", given), sign("compare", secret))) {
    await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
    return false;
  }
  const until = String(Date.now() + DAYS * 86_400_000);
  (await cookies()).set(COOKIE, `${until}.${sign(secret, `inbox ${until}`)}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86_400,
  });
  return true;
}
