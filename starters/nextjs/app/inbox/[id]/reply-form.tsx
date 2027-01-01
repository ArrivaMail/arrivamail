"use client";
import { useActionState } from "react";
import { sendReply } from "../actions";

export function ReplyForm({ messageId, to }: { messageId: string; to: string }) {
  const [state, action, pending] = useActionState(sendReply, null);
  return (
    <form action={action}>
      <input type="hidden" name="messageId" value={messageId} />
      <label htmlFor="text">Reply to {to}</label>
      <textarea id="text" name="text" rows={4} defaultValue={state?.draft} key={state?.draft} placeholder="Write your answer…" aria-describedby="result" required
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit(); }} />
      <button disabled={pending}>{pending ? "Sending…" : "Send reply"}</button>
      <p id="result" role="status" className={state?.ok ? "ok" : "bad"}>{state?.text}</p>
    </form>
  );
}
