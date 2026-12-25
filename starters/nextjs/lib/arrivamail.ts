import "server-only";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const key = process.env.ARRIVAMAIL_API_KEY;
  if (!key) throw new Error("ARRIVAMAIL_API_KEY is not set. Run: npm run setup");
  const res = await fetch(`https://api.arrivamail.com${path}`, {
    method,
    cache: "no-store",
    headers: { authorization: `Bearer ${key}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${json.error?.message} ${json.error?.next_action ?? ""}`.trim());
  return json as T;
}

export type Message = { id: string; direction: "inbound" | "outbound"; subject: string; snippet: string; from: { address: string }; received_at: string };

export const sendEmail = (to: string, subject: string, text: string) =>
  call<{ id: string; status: string }>("POST", "/v1/messages/send", { from: process.env.ARRIVAMAIL_FROM, to: [to], subject, text });

export const receivedEmails = async () =>
  (await call<{ data: Message[] }>("GET", `/v1/inboxes/${process.env.ARRIVAMAIL_INBOX_ID}/messages`)).data.filter((m) => m.direction === "inbound");
