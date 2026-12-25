"use server";
import { sendEmail } from "../lib/arrivamail";

export type State = { ok: boolean; text: string } | null;

// Before you launch: add a rate limit here, so nobody can use your form to
// send email to strangers.
export async function signUp(_: State, form: FormData): Promise<State> {
  const email = String(form.get("email") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, text: "Enter a valid email address." };
  try {
    const sent = await sendEmail(email, "Welcome!", "Thanks for signing up. Reply to this email and we will read it.");
    return sent.status === "pending_approval"
      ? { ok: true, text: "Your email is waiting for your approval. Open the link that npm run setup printed to approve it." }
      : { ok: true, text: "Your welcome email is on its way." };
  } catch (e) {
    console.error(e);
    return { ok: false, text: "We could not send your email. Please try again." };
  }
}
