// arrivamail-chat-sdk — the ArrivaMail adapter for the Vercel Chat SDK
// (the `chat` package). Email as a chat platform, honestly mapped:
//
//   chat "channel"  = an ArrivaMail inbox
//   chat "thread"   = an ArrivaMail mail thread
//   inbound mail    = a chat message (author = the sender)
//   thread.post()   = an email reply in that thread (threading set
//                     server-side by the API)
//   openDM(address) = a not-yet-started thread to that address; the
//                     first post() sends a fresh email (first line =
//                     subject, remainder = body — see README)
//
// Inbound flow: register this adapter's webhook URL as an ArrivaMail
// webhook endpoint (POST /v1/webhooks, event message.received) and
// pass the endpoint's secret as `webhookSecret`; handleWebhook
// verifies the standard webhook-signature header
// (v1,base64(HMAC-SHA256(secret, webhook-id.webhook-timestamp.body)))
// before dispatching to the Chat instance.
//
// Email has no reactions, no edits and no unsend: those Adapter
// methods throw the SDK's NotImplementedError rather than pretending.
// Typing indicators are a no-op (email has none; the SDK treats them
// as best-effort).

import { createHmac, timingSafeEqual } from "node:crypto";
import {
  Message,
  NotImplementedError,
  parseMarkdown,
  stringifyMarkdown,
} from "chat";
import type {
  Adapter,
  AdapterPostableMessage,
  ChatInstance,
  FetchOptions,
  FetchResult,
  FormattedContent,
  RawMessage,
  ThreadInfo,
  WebhookOptions,
} from "chat";
import { ArrivaMail } from "arrivamail";
import type { Message as ArrivaMailMessage } from "arrivamail";

export interface ArrivaMailChatAdapterOptions {
  /** A pre-built base client. Wins over apiKey/baseUrl. */
  client?: ArrivaMail;
  apiKey?: string;
  baseUrl?: string;
  /** The inbox this adapter speaks from (channel + openDM source). */
  inboxId?: string;
  /** Chat-SDK bot username. Default: the inbox address when known, else "arrivamail". */
  userName?: string;
  /** ArrivaMail webhook endpoint secret (whsec_…); when set, inbound
   * webhook signatures are verified and bad signatures get a 401. */
  webhookSecret?: string;
}

export interface ArrivaMailThreadId {
  inboxId: string;
  threadId?: string;
  /** Set instead of threadId for a not-yet-started DM thread. */
  newThreadTo?: string;
}

type Raw = ArrivaMailMessage;

const PREFIX = "arrivamail";

export function encodeArrivaMailThreadId(data: ArrivaMailThreadId): string {
  return data.newThreadTo
    ? `${PREFIX}:${data.inboxId}:new:${encodeURIComponent(data.newThreadTo)}`
    : `${PREFIX}:${data.inboxId}:${data.threadId}`;
}

export function decodeArrivaMailThreadId(threadId: string): ArrivaMailThreadId {
  const parts = threadId.split(":");
  if (parts[0] !== PREFIX || parts.length < 3) {
    throw new Error(`Not an ArrivaMail thread id: ${threadId}`);
  }
  if (parts[2] === "new") {
    return { inboxId: parts[1], newThreadTo: decodeURIComponent(parts.slice(3).join(":")) };
  }
  return { inboxId: parts[1], threadId: parts.slice(2).join(":") };
}

/** Flatten any AdapterPostableMessage to email text. Markdown stays
 * markdown (it is the body); AST is stringified back to markdown;
 * cards fall back to their text rendering. */
export function postableToText(message: AdapterPostableMessage): string {
  if (typeof message === "string") return message;
  const m = message as unknown as Record<string, unknown>;
  if (typeof m.markdown === "string") return m.markdown;
  if (m.ast) return stringifyMarkdown(m.ast as FormattedContent);
  if (typeof m.raw === "string") return m.raw;
  if (m.raw !== undefined) return JSON.stringify(m.raw);
  if (typeof m.text === "string") return m.text;
  return stringifyMarkdown(parseMarkdown(JSON.stringify(message)));
}

export class ArrivaMailChatAdapter implements Adapter<ArrivaMailThreadId, Raw> {
  readonly name = "arrivamail";
  readonly userName: string;
  readonly persistThreadHistory = false; // email history lives server-side

  private readonly client: ArrivaMail;
  private readonly inboxId?: string;
  private readonly webhookSecret?: string;
  private chat?: ChatInstance;

  constructor(options: ArrivaMailChatAdapterOptions = {}) {
    this.client = options.client ?? new ArrivaMail({ apiKey: options.apiKey, baseUrl: options.baseUrl });
    this.inboxId = options.inboxId;
    this.webhookSecret = options.webhookSecret;
    this.userName = options.userName ?? "arrivamail";
  }

  async initialize(chat: ChatInstance): Promise<void> {
    this.chat = chat;
  }

  // -- thread id plumbing ---------------------------------------------

  encodeThreadId(data: ArrivaMailThreadId): string {
    return encodeArrivaMailThreadId(data);
  }

  decodeThreadId(threadId: string): ArrivaMailThreadId {
    return decodeArrivaMailThreadId(threadId);
  }

  channelIdFromThreadId(threadId: string): string {
    const { inboxId } = decodeArrivaMailThreadId(threadId);
    return `${PREFIX}:${inboxId}`;
  }

  // -- message mapping --------------------------------------------------

  parseMessage(raw: Raw): Message<Raw> {
    const threadId = encodeArrivaMailThreadId({
      inboxId: raw.inbox_id,
      threadId: raw.thread_id ?? raw.id,
    });
    const text = raw.text ?? raw.snippet ?? "";
    return new Message<Raw>({
      id: raw.id,
      threadId,
      text,
      formatted: parseMarkdown(text),
      raw,
      author: {
        userId: raw.from.address,
        userName: raw.from.address,
        fullName: raw.from.name ?? raw.from.address,
        isBot: "unknown",
        isMe: raw.direction === "outbound",
      },
      metadata: {
        dateSent: new Date(raw.received_at ?? raw.created_at),
        edited: false,
      },
      attachments: (raw.attachments ?? []).map((a: Record<string, any>) => ({
        type: "file" as const,
        name: a.filename as string | undefined,
        mimeType: a.content_type as string | undefined,
        size: a.size_bytes as number | undefined,
      })),
    });
  }

  // -- reading ----------------------------------------------------------

  async fetchThread(threadId: string): Promise<ThreadInfo> {
    const decoded = decodeArrivaMailThreadId(threadId);
    if (decoded.newThreadTo || !decoded.threadId) {
      return {
        id: threadId,
        channelId: this.channelIdFromThreadId(threadId),
        isDM: true,
        metadata: { inbox_id: decoded.inboxId, new_thread_to: decoded.newThreadTo ?? null },
      };
    }
    const { thread } = await this.client.getThread(decoded.threadId);
    return {
      id: threadId,
      channelId: this.channelIdFromThreadId(threadId),
      metadata: { inbox_id: decoded.inboxId, thread_id: decoded.threadId, subject_normalised: (thread as any)?.subject_normalised ?? null },
    };
  }

  async fetchMessages(threadId: string, options?: FetchOptions): Promise<FetchResult<Raw>> {
    const decoded = decodeArrivaMailThreadId(threadId);
    if (decoded.newThreadTo || !decoded.threadId) return { messages: [] };
    const { data } = await this.client.getThread(decoded.threadId);
    const all = (data as Raw[]).map((m) => this.parseMessage(m)); // API returns chronological order
    const limit = options?.limit ?? 50;
    const direction = options?.direction ?? "backward";
    let page: Message<Raw>[];
    let nextCursor: string | undefined;
    if (direction === "forward") {
      const start = options?.cursor ? all.findIndex((m) => m.id === options.cursor) + 1 : 0;
      page = all.slice(start, start + limit);
      if (start + limit < all.length) nextCursor = page[page.length - 1]?.id;
    } else {
      const end = options?.cursor ? all.findIndex((m) => m.id === options.cursor) : all.length;
      const from = Math.max(0, (end < 0 ? all.length : end) - limit);
      page = all.slice(from, end < 0 ? all.length : end);
      if (from > 0) nextCursor = page[0]?.id;
    }
    return { messages: page, nextCursor };
  }

  async fetchMessage(threadId: string, messageId: string): Promise<Message<Raw> | null> {
    const raw = (await this.client.getMessage(messageId)) as Raw;
    if (!raw || raw.id !== messageId) return null;
    const mine = encodeArrivaMailThreadId({ inboxId: raw.inbox_id, threadId: raw.thread_id ?? raw.id });
    return mine === threadId ? this.parseMessage(raw) : null;
  }

  // -- writing ----------------------------------------------------------

  async postMessage(threadId: string, message: AdapterPostableMessage): Promise<RawMessage<Raw>> {
    const decoded = decodeArrivaMailThreadId(threadId);
    const text = postableToText(message);
    if (decoded.newThreadTo) {
      // First post to a DM thread: a fresh email. First line is the
      // subject; the remainder is the body (single-line text is both).
      const lines = text.split("\n");
      const subject = (lines[0] ?? "").slice(0, 200) || "(no subject)";
      const body = lines.length > 1 ? lines.slice(1).join("\n").replace(/^\n+/, "") : text;
      const sent = await this.client.send({
        fromInboxId: decoded.inboxId,
        to: decoded.newThreadTo,
        subject,
        text: body,
      } as any);
      const full = (await this.client.getMessage(sent.id)) as Raw;
      return {
        id: sent.id,
        threadId: encodeArrivaMailThreadId({ inboxId: decoded.inboxId, threadId: full.thread_id ?? sent.id }),
        raw: full,
      };
    }
    if (!decoded.threadId) throw new Error(`ArrivaMail adapter: thread id ${threadId} carries no thread.`);
    const { data } = await this.client.getThread(decoded.threadId);
    const last = (data as Raw[])[(data as Raw[]).length - 1];
    if (!last) {
      throw new Error(
        `ArrivaMail adapter: thread ${decoded.threadId} has no message to reply to. Email replies need a message in the thread; send a fresh email via openDM + postMessage instead.`,
      );
    }
    const sent = await this.client.reply(last.id, { text });
    const full = (await this.client.getMessage(sent.id)) as Raw;
    return { id: sent.id, threadId, raw: full };
  }

  async openDM(userId: string): Promise<string> {
    if (!this.inboxId) {
      throw new Error("ArrivaMail adapter: openDM needs the adapter's inboxId (the sending inbox) in its options.");
    }
    return encodeArrivaMailThreadId({ inboxId: this.inboxId, newThreadTo: userId });
  }

  async markAsRead(threadId: string): Promise<void> {
    const decoded = decodeArrivaMailThreadId(threadId);
    if (decoded.threadId) {
      await this.client.request("POST", `/v1/threads/${decoded.threadId}/mark-read`, {});
    }
  }

  // -- email has no reactions / edits / unsend ---------------------------

  async addReaction(): Promise<void> {
    throw new NotImplementedError("Email has no reactions.", "addReaction");
  }

  async removeReaction(): Promise<void> {
    throw new NotImplementedError("Email has no reactions.", "removeReaction");
  }

  async editMessage(): Promise<RawMessage<Raw>> {
    throw new NotImplementedError("Sent email cannot be edited.", "editMessage");
  }

  async deleteMessage(): Promise<void> {
    throw new NotImplementedError("Sent email cannot be unsent.", "deleteMessage");
  }

  async startTyping(): Promise<void> {
    // Email has no typing indicator; the SDK treats typing as best-effort.
  }

  renderFormatted(content: FormattedContent): string {
    return stringifyMarkdown(content);
  }

  // -- inbound webhooks ---------------------------------------------------

  private verifySignature(request: Request, rawBody: string): boolean {
    if (!this.webhookSecret) return false; // no secret, no trust: unsigned events are refused
    const id = request.headers.get("webhook-id") ?? "";
    const ts = request.headers.get("webhook-timestamp") ?? "";
    const sig = request.headers.get("webhook-signature") ?? "";
    // Refuse replays: the signed timestamp must be within five minutes.
    const ms = /^\d+$/.test(ts) ? Number(ts) * (ts.length > 11 ? 1 : 1000) : Date.parse(ts);
    if (!Number.isFinite(ms) || Math.abs(Date.now() - ms) > 300_000) return false;
    const expected = "v1," + createHmac("sha256", this.webhookSecret).update(`${id}.${ts}.${rawBody}`).digest("base64");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  async handleWebhook(request: Request, options?: WebhookOptions): Promise<Response> {
    const rawBody = await request.text();
    if (!this.verifySignature(request, rawBody)) {
      return Response.json({ error: "signature_invalid" }, { status: 401 });
    }
    let evt: any;
    try {
      evt = JSON.parse(rawBody);
    } catch {
      return Response.json({ error: "invalid_json" }, { status: 400 });
    }
    if (evt?.type !== "message.received" || !evt?.data?.message_id) {
      return Response.json({ received: true, handled: false, type: evt?.type ?? null });
    }
    if (!this.chat) {
      return Response.json({ error: "adapter_not_initialized" }, { status: 500 });
    }
    const raw = (await this.client.getMessage(String(evt.data.message_id))) as Raw;
    const message = this.parseMessage(raw);
    const task = this.chat.processMessage(this, message.threadId, message, options);
    if (options?.waitUntil) {
      options.waitUntil(task);
      return Response.json({ received: true, handled: true });
    }
    await task;
    return Response.json({ received: true, handled: true });
  }
}

/** Factory in the Chat SDK's adapter style: `createArrivaMailAdapter({ apiKey, inboxId, webhookSecret })`. */
export function createArrivaMailAdapter(options: ArrivaMailChatAdapterOptions = {}): ArrivaMailChatAdapter {
  return new ArrivaMailChatAdapter(options);
}

export default createArrivaMailAdapter;
