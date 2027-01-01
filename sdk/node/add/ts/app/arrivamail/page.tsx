import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { conversations } from "../../lib/arrivamail/client";
import { inboxReady, isOwner } from "../../lib/arrivamail/owner";
import { practiceOrder } from "./actions";
import { Refresh, SignInForm } from "./forms";
import css from "./inbox.module.css";

export const metadata = { title: "Inbox", robots: { index: false } };

type Props = { searchParams: Promise<{ practice?: string }> };

export default function Page(props: Props) {
  return <main className={css.page}><Suspense fallback={<p>Opening your inbox…</p>}><Inbox {...props} /></Suspense></main>;
}

async function Inbox({ searchParams }: Props) {
  await connection(); // always show live email, never a saved copy
  if (!inboxReady()) notFound();
  if (!(await isOwner())) return <><h1>Inbox</h1><SignInForm /></>;
  const list = await conversations();
  const development = process.env.NODE_ENV === "development";
  return (
    <>
      <Refresh />
      <h1>Inbox</h1>
      <p>Customers can reply to any email you send. Their answers arrive here.</p>
      {development && (
        <form action={practiceOrder}>
          <button>Try it with a practice customer</button>
          {(await searchParams).practice === "failed" && (
            <p role="status" className={css.bad}>That did not work. The practice customer is only for new accounts you have not claimed. Send an email to {process.env.ARRIVAMAIL_FROM} instead.</p>
          )}
        </form>
      )}
      {list.length === 0 && <p>No emails yet. Send one to <strong>{process.env.ARRIVAMAIL_FROM}</strong>.</p>}
      <ul className={css.list}>
        {list.map(({ latest, customer, unread }) => (
          <li key={latest.thread_id}>
            <Link href={`/arrivamail/${latest.thread_id}`}>
              <strong>{customer!.from.name || customer!.from.address}</strong>{unread && <span className={css.new}>New</span>}
              <br />{customer!.subject || "(no subject)"}
              <br /><span className={css.soft}>{latest.direction === "outbound" && "You: "}{latest.snippet.slice(0, 120)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {development && process.env.ARRIVAMAIL_CLAIM_URL && (
        <p className={css.soft}>Your free account lasts 3 days until you <a href={process.env.ARRIVAMAIL_CLAIM_URL}>confirm your email to keep it</a>.</p>
      )}
    </>
  );
}
