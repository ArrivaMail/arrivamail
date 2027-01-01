import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { conversation, type Message } from "../../../lib/arrivamail";
import { isOwner } from "../../../lib/owner";
import { Refresh } from "../refresh";
import { ReplyForm } from "./reply-form";

export const dynamic = "force-dynamic";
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
    <li className={mine ? "mine" : "theirs"}>
      <p className="soft">{mine ? "You" : m.from.name || m.from.address} · <time dateTime={m.received_at}>{new Date(m.received_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time>{mine && ` · ${m.status.replace("_", " ")}`}</p>
      <p className="text">{text}</p>
      {earlier && <details><summary>Earlier emails</summary><p className="text soft">{earlier}</p></details>}
      {!mine && m.suspicious && m.auth_results?.header_present && <p className="bad">We could not confirm who sent this. Be careful with links.</p>}
    </li>
  );
}

export default async function Conversation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isOwner((await headers()).get("authorization")) || !/^thr_[a-z0-9]+$/.test(id)) notFound();
  const messages = await conversation(id);
  const last = messages.findLast((m) => m.direction === "inbound");
  if (!last) notFound();
  return (
    <div className="narrow">
      <Refresh />
      <Link className="back" href="/inbox">← Inbox</Link>
      <h1>{messages[0].subject || "(no subject)"}</h1>
      <ol className="thread">{messages.map((m) => <Email key={m.id} m={m} />)}</ol>
      <ReplyForm messageId={last.id} to={last.from.name || last.from.address} />
    </div>
  );
}
