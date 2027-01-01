"use server";
import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { conversations, practiceEmail, reply } from "../../lib/arrivamail/client";
import { sendReceipt } from "../../lib/arrivamail/emails";
import { isOwner, signInOwner } from "../../lib/arrivamail/owner";

export type FormState = { ok: boolean; text: string } | null;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  if (!(await signInOwner(String(form.get("password") ?? "")))) return { ok: false, text: "That password is not right." };
  redirect("/arrivamail");
}

export async function sendReply(_: FormState, form: FormData): Promise<FormState> {
  // Server Actions can be called from any address, so this one checks for itself.
  if (!(await isOwner())) return { ok: false, text: "Please sign in again." };
  const messageId = String(form.get("messageId") ?? "");
  const text = String(form.get("text") ?? "").trim();
  if (!text || !/^msg_[a-z0-9]+$/.test(messageId)) return { ok: false, text: "Write a reply first." };
  try {
    // The same answer to the same email is sent once, even after a double click.
    const sent = await reply(messageId, text, `reply/${createHash("sha256").update(`${messageId}\n${text}`).digest("hex")}`);
    revalidatePath("/arrivamail", "layout");
    return { ok: true, text: sent.status === "pending_approval" ? "Your reply is waiting for your approval in ArrivaMail." : "Reply sent." };
  } catch (e) {
    console.error(e);
    return { ok: false, text: "We could not send your reply. Please try again." };
  }
}

/** Sends a receipt to ArrivaMail's test address, then has that pretend customer write back. */
export async function practiceOrder() {
  if (process.env.NODE_ENV !== "development") throw new Error("Not allowed");
  const customer = "delivered@sim.arrivamail.test";
  const order = `practice_${randomUUID().slice(0, 8)}`;
  let thread = "";
  try {
    await sendReceipt(customer, { id: order, total: "$19.95" });
    await practiceEmail({
      from: customer,
      subject: `Re: Your receipt (order ${order.slice(-8)})`,
      text: "Hi, can you add my company name to this receipt?\n\nIt is Lovelace Ltd.\n\nThanks,\nAda",
    });
    thread = (await conversations()).find((c) => c.customer?.subject.includes(order.slice(-8)))?.latest.thread_id ?? "";
  } catch (e) {
    console.error(e);
    redirect("/arrivamail?practice=failed");
  }
  redirect(thread ? `/arrivamail/${thread}` : "/arrivamail");
}
