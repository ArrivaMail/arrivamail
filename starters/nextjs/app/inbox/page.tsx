import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { conversations } from "../../lib/arrivamail";
import { demo } from "../../lib/demo";
import { isOwner } from "../../lib/owner";
import { practiceOrder } from "./actions";
import { Refresh } from "./refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inbox", robots: { index: false } };

export default async function Inbox({ searchParams }: { searchParams: Promise<{ practice?: string }> }) {
  if (!isOwner((await headers()).get("authorization"))) notFound();
  const list = await conversations();
  const development = process.env.NODE_ENV === "development" && !demo;
  return (
    <div className="narrow">
      <Refresh />
      <h1>Inbox</h1>
      <p className="lead">Customers can reply to any email you send. Their answers arrive here.</p>
      {development && (
        <form action={practiceOrder}>
          <button>Try it with a practice customer</button>
          {(await searchParams).practice === "failed" && (
            <p role="status" className="bad">That did not work. The practice customer is only for new accounts you have not claimed. Send an email to {process.env.ARRIVAMAIL_FROM} instead.</p>
          )}
        </form>
      )}
      {list.length === 0 && <p>No emails yet. Send one to <strong>{process.env.ARRIVAMAIL_FROM}</strong>.</p>}
      <ul className="list">
        {list.map(({ latest, customer, unread }) => (
          <li key={latest.thread_id}>
            <Link href={`/inbox/${latest.thread_id}`}>
              <span className="avatar" aria-hidden="true">{(customer!.from.name || customer!.from.address)[0].toUpperCase()}</span>
              <span className="row">
                <span className="who"><strong>{customer!.from.name || customer!.from.address}</strong>{unread && <span className="new">New</span>}<time className="soft" dateTime={latest.received_at}>{new Date(latest.received_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</time></span>
                <span className="line">{customer!.subject || "(no subject)"}</span>
                <span className="line soft">{latest.direction === "outbound" && "You: "}{latest.snippet.slice(0, 160)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {development && process.env.ARRIVAMAIL_CLAIM_URL && (
        <p className="soft">Your free account lasts 3 days until you <a href={process.env.ARRIVAMAIL_CLAIM_URL}>confirm your email to keep it</a>.</p>
      )}
    </div>
  );
}
