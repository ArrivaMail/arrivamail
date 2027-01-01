import "server-only";

const BASE = process.env.ARRIVAMAIL_BASE_URL ?? "https://api.arrivamail.com";

async function call<T>(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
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
export type Message = { id: string; direction: "inbound" | "outbound"; subject: string; snippet: string; from: { address: string }; received_at: string };

/** Sending again with the same idempotency key does not send a second email. */
export const sendEmail = ({ to, ...email }: Email, idempotencyKey: string) =>
  call<{ id: string; status: string }>(
    "POST", "/v1/messages/send", { from: process.env.ARRIVAMAIL_FROM, to: [to], ...email }, idempotencyKey,
  );

export const receivedEmails = async () =>
  (await call<{ data: Message[] }>("GET", `/v1/inboxes/${process.env.ARRIVAMAIL_INBOX_ID}/messages`)).data.filter((m) => m.direction === "inbound");
