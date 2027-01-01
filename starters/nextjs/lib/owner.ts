import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { demo } from "./demo";

const sha = (s: string) => createHash("sha256").update(s).digest();

/** Your customers' emails are private. On your computer the inbox is open to you.
 *  On a live site it asks for INBOX_PASSWORD, and stays closed if that is not set. The demo holds no real email, so it is open. */
export function isOwner(authorization: string | null): boolean {
  if (process.env.NODE_ENV === "development" || demo) return true;
  const password = process.env.INBOX_PASSWORD;
  if (!password || !authorization?.startsWith("Basic ")) return false;
  const given = Buffer.from(authorization.slice(6), "base64").toString();
  return timingSafeEqual(sha(given.slice(given.indexOf(":") + 1)), sha(password));
}
