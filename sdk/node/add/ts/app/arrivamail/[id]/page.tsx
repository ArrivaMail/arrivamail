import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { conversation, type Message } from "../../../lib/arrivamail/client";
import { isOwner } from "../../../lib/arrivamail/owner";
import { Refresh, ReplyForm } from "../forms";
import css from "../inbox.module.css";

export const metadata = { title: "Conversation", robots: { index: false } };

// Email apps repeat the earlier emails under a reply. Keep them, folded away.
function split(text: string) {
  const at = text.search(/^(On .{5,200}wrote:|-{2,} ?Original Message ?-{2,}|>.*)\s*$/m);
  return at > 0 ? [text.slice(0, at).trim(), text.slice(at).trim()] : [text.trim(), ""];
}

// Emails are shown as plain text, never as HTML, so nothing in one can run here.
function Email({ m }: { m: Message }) {
  const [text, earlier] = split(m.text || m.snippet);
  const mine = m.direction === "outbound";
  return (
    <li className={mine ? css.mine : css.theirs}>
      <p className={css.soft}>{mine ? "You" : m.from.name || m.from.address} · <time dateTime={m.received_at}>{new Date(m.received_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time>{mine && ` · ${m.status.replace("_", " ")}`}</p>
      <p className={css.text}>{text}</p>
      {earlier && <details><summary>Earlier emails</summary><p className={css.text}>{earlier}</p></details>}
      {!mine && m.suspicious && m.auth_results?.header_present && <p className={css.bad}>We could not confirm who sent this. Be careful with links.</p>}
    </li>
  );
}

type Props = { params: Promise<{ id: string }> };

export default function Page(props: Props) {
  return <main className={css.page}><Suspense fallback={<p>Opening the conversation…</p>}><Conversation {...props} /></Suspense></main>;
}

async function Conversation({ params }: Props) {
  await connection(); // always show live email, never a saved copy
  const { id } = await params;
  if (!(await isOwner()) || !/^thr_[a-z0-9]+$/.test(id)) notFound();
  const messages = await conversation(id);
  const last = messages.filter((m) => m.direction === "inbound").at(-1);
  if (!last) notFound();
  return (
    <>
      <Refresh />
      <p><Link href="/arrivamail">← Inbox</Link></p>
      <h1>{messages[0].subject || "(no subject)"}</h1>
      <ol className={css.thread}>{messages.map((m) => <Email key={m.id} m={m} />)}</ol>
      <ReplyForm messageId={last.id} to={last.from.name || last.from.address} />
    </>
  );
}
