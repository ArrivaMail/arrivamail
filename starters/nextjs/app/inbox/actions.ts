"use server";
import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { conversations, practiceEmail, reply } from "../../lib/arrivamail";
import { demo } from "../../lib/demo";
import { sendReceipt } from "../../lib/emails";
import { isOwner } from "../../lib/owner";

export type ReplyState = { ok: boolean; text: string; draft?: string } | null;

// Server Actions can be called from any address, so each one checks for itself.
const mustBeOwner = async () => {
  if (!isOwner((await headers()).get("authorization"))) throw new Error("Not allowed");
};

export async function sendReply(_: ReplyState, form: FormData): Promise<ReplyState> {
  await mustBeOwner();
  const messageId = String(form.get("messageId") ?? "");
  const text = String(form.get("text") ?? "").trim();
  if (!text || !/^msg_[a-z0-9]+$/.test(messageId)) return { ok: false, text: "Write a reply first." };
  if (demo) return { ok: true, text: "This is a demo, so your reply was not sent. In your app, it goes out now." };
  try {
    // The same answer to the same email is sent once, even after a double click.
    const sent = await reply(messageId, text, `reply/${createHash("sha256").update(`${messageId}\n${text}`).digest("hex")}`);
    revalidatePath("/inbox", "layout");
    return { ok: true, text: sent.status === "pending_approval" ? "Your reply is waiting for your approval in ArrivaMail." : "Reply sent." };
  } catch (e) {
    console.error(e);
    return { ok: false, text: "We could not send your reply. Please try again.", draft: text };
  }
}

/** Sends a real receipt to ArrivaMail's test address, then has that pretend customer write back. */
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
    redirect("/inbox?practice=failed");
  }
  redirect(thread ? `/inbox/${thread}` : "/inbox");
}
