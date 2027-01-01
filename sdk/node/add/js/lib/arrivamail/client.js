import "server-only";

const BASE = process.env.ARRIVAMAIL_BASE_URL ?? "https://api.arrivamail.com";

async function call(method, path, body, idempotencyKey) {
    const key = process.env.ARRIVAMAIL_API_KEY;
    if (!key)
        throw new Error("ARRIVAMAIL_API_KEY is not set.");
    const request = () => fetch(`${BASE}${path}`, {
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
        if (!idempotencyKey)
            throw e;
        return null;
    });
    if (!res || (res.status >= 500 && idempotencyKey))
        res = await request();

    const json = await res.json().catch(() => null);
    if (!res.ok)
        throw new Error(`ArrivaMail ${res.status}: ${json?.error?.message ?? ""} ${json?.error?.next_action ?? ""}`.trim());
    return json;
}

const id = encodeURIComponent;

/** Sending again with the same idempotency key does not send a second email. */
export const sendEmail = ({ to, ...email }, idempotencyKey) => call("POST", "/v1/messages/send", { from: process.env.ARRIVAMAIL_FROM, to: [to], ...email }, idempotencyKey);

/** One entry for each conversation a customer has written in, newest first. */
export async function conversations() {
    const { data } = await call("GET", `/v1/inboxes/${process.env.ARRIVAMAIL_INBOX_ID}/messages?limit=100`);
    const threads = new Map();
    for (const m of data.sort((a, b) => b.received_at.localeCompare(a.received_at))) {
        const t = threads.get(m.thread_id) ?? { latest: m, unread: false };
        if (m.direction === "inbound") {
            t.customer ??= m;
            t.unread ||= !m.read_at;
        }
        threads.set(m.thread_id, t);
    }
    return [...threads.values()].filter((t) => t.customer);
}

/** Every email in a conversation, oldest first, with its full text. Reading an email marks it as read. */
export async function conversation(threadId) {
    const { messages } = await call("GET", `/v1/threads/${id(threadId)}`);
    return Promise.all(messages.slice(-50).map((m) => call("GET", `/v1/messages/${id(m.id)}`)));
}

/** ArrivaMail adds the subject and headers that keep the answer in the customer's thread. */
export const reply = (messageId, text, idempotencyKey) => call("POST", `/v1/messages/${id(messageId)}/reply`, { text }, idempotencyKey);

/** Practice only: puts an email from a pretend customer in your inbox. Works until you claim the account. */
export const practiceEmail = (email) => call("POST", `/v1/sandbox/inboxes/${process.env.ARRIVAMAIL_INBOX_ID}/simulate`, { scenario: "custom", ...email });
