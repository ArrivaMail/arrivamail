import "server-only";
import { demo, demoCall } from "./demo";

const BASE = process.env.ARRIVAMAIL_BASE_URL ?? "https://api.arrivamail.com";

async function call<T>(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  if (demo) return demoCall(method, path) as T;
  const key = process.env.ARRIVAMAIL_API_KEY;
  if (!key) throw new Error("ARRIVAMAIL_API_KEY is not set. Run: npm run setup");
  const request = () =>
    fetch(`${BASE}${path}`, {
      method,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        authorization: `Bearer ${key}`,
        ...(body ? { "content-type": "application/json" } : {}),
        ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

  // Try once more after a dropped connection or server error, but only when the
  // idempotency key makes a repeat safe.
  let res = await request().catch((e) => {
    if (!idempotencyKey) throw e;
    return null;
  });
  if (!res || (res.status >= 500 && idempotencyKey)) res = await request();

  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`ArrivaMail ${res.status}: ${json?.error?.message ?? ""} ${json?.error?.next_action ?? ""}`.trim());
  return json as T;
}

export type Email = { to: string; subject: string; html: string; text: string };
export type Message = {
  id: string; thread_id: string; direction: "inbound" | "outbound"; status: string; subject: string; snippet: string;
  from: { address: string; name: string | null }; to: string[]; received_at: string; read_at: string | null;
  text?: string | null; suspicious: boolean; auth_results: { header_present: boolean } | null;
};

/** Sending again with the same idempotency key does not send a second email. */
export const sendEmail = ({ to, ...email }: Email, idempotencyKey: string) =>
  call<{ id: string; status: string }>(
    "POST", "/v1/messages/send", { from: process.env.ARRIVAMAIL_FROM, to: [to], ...email }, idempotencyKey,
  );

const id = encodeURIComponent;

/** One entry for each conversation a customer has written in, newest first. */
export async function conversations() {
  const { data } = await call<{ data: Message[] }>("GET", `/v1/inboxes/${process.env.ARRIVAMAIL_INBOX_ID}/messages?limit=100`);
  const threads = new Map<string, { latest: Message; customer?: Message; unread: boolean }>();
  for (const m of data.sort((a, b) => b.received_at.localeCompare(a.received_at))) {
    const t = threads.get(m.thread_id) ?? { latest: m, unread: false };
    if (m.direction === "inbound") { t.customer ??= m; t.unread ||= !m.read_at; }
    threads.set(m.thread_id, t);
  }
  return [...threads.values()].filter((t) => t.customer);
}

/** Every email in a conversation, oldest first, with its full text. Reading an email marks it as read. */
export async function conversation(threadId: string) {
  const { messages } = await call<{ messages: Message[] }>("GET", `/v1/threads/${id(threadId)}`);
  return Promise.all(messages.slice(-50).map((m) => call<Message>("GET", `/v1/messages/${id(m.id)}`)));
}

/** ArrivaMail adds the subject and headers that keep the answer in the customer's thread. */
export const reply = (messageId: string, text: string, idempotencyKey: string) =>
  call<{ id: string; status: string }>("POST", `/v1/messages/${id(messageId)}/reply`, { text }, idempotencyKey);

/** Practice only: puts an email from a pretend customer in your inbox. Works until you claim the account. */
export const practiceEmail = (email: { from: string; subject: string; text: string }) =>
  call<{ message_id: string }>("POST", `/v1/sandbox/inboxes/${process.env.ARRIVAMAIL_INBOX_ID}/simulate`, { scenario: "custom", ...email });
