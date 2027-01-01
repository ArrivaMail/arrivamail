import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { conversations } from "../../lib/arrivamail";
import { isOwner } from "../../lib/owner";
import { practiceOrder } from "./actions";
import { Refresh } from "./refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inbox", robots: { index: false } };

export default async function Inbox({ searchParams }: { searchParams: Promise<{ practice?: string }> }) {
  if (!isOwner((await headers()).get("authorization"))) notFound();
  const list = await conversations();
  const development = process.env.NODE_ENV === "development";
  return (
    <main>
      <Refresh />
      <h1>Inbox</h1>
      <p>Customers can reply to any email you send. Their answers arrive here.</p>
      {development && (
        <form action={practiceOrder}>
          <button>Try it with a practice customer</button>
          {(await searchParams).practice === "failed" && (
            <p role="status" className="bad">That did not work. The practice customer is only for new accounts you have not claimed. Send an email to {process.env.ARRIVAMAIL_FROM} instead.</p>
          )}
        </form>
      )}
      {list.length === 0 && <p>No emails yet. Send one to <strong>{process.env.ARRIVAMAIL_FROM}</strong>.</p>}
      <ul>
        {list.map(({ latest, customer, unread }) => (
          <li key={latest.thread_id}>
            <Link href={`/inbox/${latest.thread_id}`}>
              <strong>{customer!.from.name || customer!.from.address}</strong>{unread && <span className="new">New</span>}
              <br />{customer!.subject || "(no subject)"}
              <br /><span className="soft">{latest.direction === "outbound" && "You: "}{latest.snippet.slice(0, 120)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {development && process.env.ARRIVAMAIL_CLAIM_URL && (
        <p className="soft">Your free account lasts 3 days until you <a href={process.env.ARRIVAMAIL_CLAIM_URL}>confirm your email to keep it</a>.</p>
      )}
    </main>
  );
}
