"use server";
import { headers } from "next/headers";
import { demo } from "../lib/demo";
import { sendWelcome } from "../lib/emails";
import { allowSignUp } from "../lib/rate-limit";

export type State = { ok: boolean; text: string; email?: string } | null;

export async function signUp(_: State, form: FormData): Promise<State> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email)) return { ok: false, text: "Enter an email address like ada@example.com.", email };

  // Your host must set this header itself, or visitors can fake it.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (!allowSignUp(ip)) return { ok: false, text: "Too many sign-ups. Please try again in an hour.", email };

  if (demo) return { ok: true, text: "This is a demo, so no email was sent. In your app, the welcome email goes out now." };

  // Save the new user in your database here.

  try {
    const sent = await sendWelcome(email);
    if (sent.status === "pending_approval" && process.env.NODE_ENV === "development") {
      return { ok: true, text: "Your email is waiting for your approval. Open the link that the first run printed to approve it." };
    }
    return { ok: true, text: "Your welcome email is on its way." };
  } catch (e) {
    console.error(e);
    return { ok: false, text: "We could not send your email. Please try again.", email };
  }
}
