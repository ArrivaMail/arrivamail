"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { sendReply, signIn } from "./actions";
import css from "./inbox.module.css";

/** Checks for new email every 10 seconds while the page is in view. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 10_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action}>
      <label htmlFor="password">Inbox password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      <button disabled={pending}>{pending ? "Checking…" : "Open the inbox"}</button>
      <p role="status" className={css.bad}>{state?.text}</p>
    </form>
  );
}

export function ReplyForm({ messageId, to }: { messageId: string; to: string }) {
  const [state, action, pending] = useActionState(sendReply, null);
  return (
    <form action={action}>
      <input type="hidden" name="messageId" value={messageId} />
      <label htmlFor="text">Reply to {to}</label>
      <textarea id="text" name="text" rows={4} required />
      <button disabled={pending}>{pending ? "Sending…" : "Send reply"}</button>
      <p role="status" className={state?.ok ? css.ok : css.bad}>{state?.text}</p>
    </form>
  );
}
