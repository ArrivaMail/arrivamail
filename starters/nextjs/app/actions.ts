"use server";
import { headers } from "next/headers";
import { sendWelcome } from "../lib/emails";
import { allowSignUp } from "../lib/rate-limit";

export type State = { ok: boolean; text: string } | null;

export async function signUp(_: State, form: FormData): Promise<State> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email)) return { ok: false, text: "Enter a valid email address." };

  // Your host must set this header itself, or visitors can fake it.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (!allowSignUp(ip)) return { ok: false, text: "Too many sign-ups. Please try again in an hour." };

  // Save the new user in your database here.

  try {
    const sent = await sendWelcome(email);
    if (sent.status === "pending_approval" && process.env.NODE_ENV === "development") {
      return { ok: true, text: "Your email is waiting for your approval. Open the link that npm run setup printed to approve it." };
    }
    return { ok: true, text: "Your welcome email is on its way." };
  } catch (e) {
    console.error(e);
    return { ok: false, text: "We could not send your email. Please try again." };
  }
}
