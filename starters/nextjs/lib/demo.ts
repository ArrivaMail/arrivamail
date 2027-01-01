import "server-only";

/** With ARRIVAMAIL_DEMO=1 the app shows the made-up emails below. It never contacts
 *  ArrivaMail and never sends email, so a demo can be open to everyone. */
export const demo = process.env.ARRIVAMAIL_DEMO === "1";

const ACME = { address: "hello@acme.example", name: "Acme" };
const mail = (id: string, thread: string, from: { address: string; name: string }, hoursAgo: number, subject: string, text: string, unread = false) => {
  const received_at = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
  const mine = from === ACME;
  return {
    id: `msg_${id}`, thread_id: `thr_${thread}`, direction: mine ? "outbound" : "inbound", status: mine ? "delivered" : "received",
    subject, snippet: text.replace(/\s+/g, " "), from, to: [], received_at, read_at: unread ? null : received_at, text,
    suspicious: false, auth_results: null,
  };
};

const sample = () => {
  const ada = { address: "ada@example.com", name: "Ada Park" };
  const sam = { address: "sam@example.com", name: "Sam Rivera" };
  const mina = { address: "mina@example.com", name: "Mina Osei" };
  return [
    mail("a1", "a", ACME, 3, "Your receipt (order 8f21c0de)", "Thank you for your order\n\nTotal paid: $19.95\n\nQuestions? Reply to this email and we will help."),
    mail("a2", "a", ada, 1, "Re: Your receipt (order 8f21c0de)", "Hi, can you add my company name to this receipt?\n\nIt is Park Studio Ltd.\n\nThanks,\nAda", true),
    mail("b1", "b", ACME, 30, "Welcome!", "Thanks for signing up. Reply to this email and we will read it."),
    mail("b2", "b", sam, 28, "Re: Welcome!", "Glad to be here. Can I invite the rest of my team, or is it one person for each account?"),
    mail("b3", "b", ACME, 27, "Re: Welcome!", "Hi Sam, yes. Open Settings, then Team, and add their email addresses. There is no limit."),
    mail("b4", "b", sam, 26, "Re: Welcome!", "Found it, all six of us are in. Thank you!"),
    mail("c1", "c", mina, 74, "Do you ship to Ghana?", "Hello,\n\nI would like to order two for our office in Accra. Do you ship there, and how long does it take?\n\nMina"),
    mail("c2", "c", ACME, 73, "Re: Do you ship to Ghana?", "Hi Mina, we do. Orders to Accra take 5 to 8 working days, and you get a tracking link by email."),
  ];
};

/** Answers like the ArrivaMail API, from the emails above. */
export function demoCall(method: string, path: string): unknown {
  if (method !== "GET") return { id: "msg_demo", status: "demo" };
  const all = sample();
  const last = path.split("/").pop()!;
  if (path.startsWith("/v1/threads/")) return { messages: all.filter((m) => m.thread_id === last) };
  if (path.startsWith("/v1/messages/")) return all.find((m) => m.id === last);
  return { data: all };
}
