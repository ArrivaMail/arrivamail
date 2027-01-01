var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var arrivamail_exports = {};
__export(arrivamail_exports, {
  ArrivaMail: () => ArrivaMail,
  ArrivaMailError: () => ArrivaMailError,
  VERSION: () => VERSION,
  default: () => arrivamail_default
});
module.exports = __toCommonJS(arrivamail_exports);
const VERSION = "0.5.0";
class ArrivaMailError extends Error {
  constructor({ status = 0, code = "network_error", message, nextAction = null, requestId = null, details = void 0 } = {}) {
    super(message ?? code);
    this.name = "ArrivaMailError";
    this.status = status;
    this.code = code;
    this.nextAction = nextAction;
    this.next_action = nextAction;
    this.requestId = requestId;
    this.request_id = requestId;
    if (details !== void 0) this.details = details;
  }
}
const qs = (params) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v === void 0 || v === null) continue;
    u.set(k, String(v));
  }
  const s = u.toString();
  return s ? `?${s}` : "";
};
function assertSecureBase(baseUrl) {
  let u;
  try {
    u = new URL(baseUrl);
  } catch {
    u = null;
  }
  const local = u && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  if (!u || !(u.protocol === "https:" || u.protocol === "http:" && local)) {
    throw new ArrivaMailError({ code: "insecure_base_url", message: "ArrivaMail: baseUrl must use https (plain http is accepted only for localhost), so an API key is never sent unencrypted.", nextAction: "Use https://api.arrivamail.com." });
  }
}
class ArrivaMail {
  /**
   * @param {{ apiKey: string, baseUrl?: string, fetchFn?: typeof fetch, timeoutMs?: number }} opts
   * baseUrl is the API host root (paths already include /v1); default
   * https://api.arrivamail.com — override with ARRIVAMAIL_BASE_URL locally.
   */
  // Per inbox created by this client: the instant after which mail is new.
  // It starts at the inbox's creation and moves to each message a wait
  // returns, so a code that lands before the wait begins is never missed
  // and a code already returned is never returned twice.
  #marks;
  #mark(inboxId, at) {
    if (!inboxId || !at) return;
    if (this.#marks.size >= 1e4) this.#marks.clear();
    this.#marks.set(inboxId, at);
  }
  constructor({ apiKey, baseUrl, fetchFn, timeoutMs = 14e4 } = {}) {
    const env = typeof process !== "undefined" ? process.env ?? {} : {};
    apiKey = apiKey ?? env.ARRIVAMAIL_API_KEY;
    baseUrl = baseUrl ?? env.ARRIVAMAIL_BASE_URL ?? "https://api.arrivamail.com";
    if (!apiKey) throw new ArrivaMailError({ code: "missing_api_key", message: "ArrivaMail: apiKey is required (an ak_live_\u2026 / ak_test_\u2026 key, an inbox token, or the bootstrap secret).", nextAction: "Pass { apiKey } to the constructor or set ARRIVAMAIL_API_KEY." });
    this.apiKey = apiKey;
    this.baseUrl = String(baseUrl).replace(/\/+$/, "");
    assertSecureBase(this.baseUrl);
    this.timeoutMs = timeoutMs;
    this.#marks = /* @__PURE__ */ new Map();
    this.fetchFn = fetchFn ?? ((...args) => globalThis.fetch(...args));
  }
  async #request(method, path, body, opts = {}) {
    let res, text;
    try {
      res = await this.fetchFn(`${this.baseUrl}${path}`, {
        method,
        // Never follow a redirect: the API does not issue any, and
        // following one could carry the key to another host.
        redirect: "manual",
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: {
          "user-agent": `arrivamail-node/${VERSION}`,
          ...opts.noAuth ? {} : { authorization: `Bearer ${opts.apiKey ?? this.apiKey}` },
          ...body !== void 0 ? { "content-type": "application/json" } : {},
          ...opts.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}
        },
        ...body !== void 0 ? { body: JSON.stringify(body) } : {}
      });
      text = await res.text();
    } catch (e) {
      throw new ArrivaMailError({ code: "network_error", message: `ArrivaMail: request to ${path} failed: ${e?.message ?? e}`, nextAction: "Check baseUrl / network and retry." });
    }
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const err = data?.error ?? {};
      throw new ArrivaMailError({
        status: res.status,
        code: err.code ?? `http_${res.status}`,
        message: err.message ?? `ArrivaMail: HTTP ${res.status} on ${method} ${path}`,
        nextAction: err.next_action ?? null,
        requestId: err.request_id ?? null,
        details: err.details
      });
    }
    return data;
  }
  /**
   * POST /v1/sandbox/provision — step 0 of the golden path: NO credential,
   * NO human. Mints a fenced sandbox-live account + API key in one call
   * (inbox #1 pre-created; claim_url for the human sponsor in the
   * response). Static because it runs BEFORE any key exists:
   *   const prov = await ArrivaMail.provision();
   *   const am = new ArrivaMail({ apiKey: prov.api_key });
   * `callOpts.idempotencyKey` is accepted by every create/send method
   * below and sent as the Idempotency-Key header (server replays the
   * stored response on a retry with the same key + body).
   */
  static async provision({ baseUrl, name, fetchFn } = {}) {
    const c = new ArrivaMail({ apiKey: "ak_live_provision_placeholder", baseUrl, fetchFn });
    return c.#request("POST", "/v1/sandbox/provision", name ? { name } : {}, { noAuth: true });
  }
  /** Instance twin of ArrivaMail.provision() (the route ignores auth). */
  provisionSandbox(opts = {}) {
    return this.#request("POST", "/v1/sandbox/provision", opts, { noAuth: true });
  }
  // ---- inboxes -------------------------------------------------------------
  /** POST /v1/inboxes → { id, address, inbox_token, expires_at, … } */
  async createInbox(opts = {}, callOpts = {}) {
    const inbox = await this.#request("POST", "/v1/inboxes", opts, callOpts);
    this.#mark(inbox?.id, inbox?.created_at);
    return inbox;
  }
  /** GET /v1/inboxes → { data: [inbox…], next_cursor } */
  listInboxes() {
    return this.#request("GET", "/v1/inboxes");
  }
  /** GET /v1/inboxes/{id} */
  getInbox(inboxId) {
    return this.#request("GET", `/v1/inboxes/${encodeURIComponent(inboxId)}`);
  }
  /** DELETE /v1/inboxes/{id} → { deleted: true } */
  deleteInbox(inboxId) {
    return this.#request("DELETE", `/v1/inboxes/${encodeURIComponent(inboxId)}`);
  }
  // ---- messages ------------------------------------------------------------
  /** GET /v1/inboxes/{id}/messages → { data: [summary…], next_cursor, total } */
  listMessages(inboxId, opts = {}) {
    return this.#request("GET", `/v1/inboxes/${encodeURIComponent(inboxId)}/messages${qs({
      direction: opts.direction,
      unread: opts.unread,
      label: opts.label,
      from_contains: opts.fromContains,
      subject_contains: opts.subjectContains,
      q: opts.q,
      limit: opts.limit,
      include_held: opts.includeHeld
    })}`);
  }
  /** GET /v1/messages/{id} → full message (marks read unless markRead:false) */
  getMessage(messageId, opts = {}) {
    return this.#request("GET", `/v1/messages/${encodeURIComponent(messageId)}${qs({ mark_read: opts.markRead === false ? "false" : void 0 })}`);
  }
  /**
   * GET /v1/inboxes/{id}/wait — block for a matching inbound message.
   * The server holds each call ≤120s; this loops (advancing via the returned
   * cursor / the `since` window) until the caller's total `timeout`
   * (seconds, default 60) elapses. A timeout is a RESULT, never an error:
   * { status: "timeout", waited_ms, for, cursor } — resume with since=cursor.
   * On a match returns { status: "matched", message, code?, links?, … }.
   */
  async waitFor({ inboxId, for: want = "message", timeout = 60, fromContains, subjectContains, since } = {}) {
    if (!inboxId) throw new ArrivaMailError({ code: "validation_failed", message: "waitFor: inboxId is required.", nextAction: "Pass the id returned by createInbox()." });
    const deadline = Date.now() + Math.max(1, timeout) * 1e3;
    let cursor = since ?? this.#marks.get(inboxId);
    let last = null;
    for (; ; ) {
      const remainingS = Math.max(1, Math.ceil((deadline - Date.now()) / 1e3));
      const holdS = Math.min(120, remainingS);
      const result = await this.#request("GET", `/v1/inboxes/${encodeURIComponent(inboxId)}/wait${qs({
        for: want,
        timeout: holdS,
        since: cursor,
        from_contains: fromContains,
        subject_contains: subjectContains
      })}`);
      if (result?.status === "matched") {
        if (this.#marks.has(inboxId)) this.#mark(inboxId, result.message?.received_at);
        return result;
      }
      last = result;
      if (result?.cursor) cursor = result.cursor;
      if (Date.now() >= deadline) return last ?? { status: "timeout", waited_ms: timeout * 1e3, for: want, cursor: cursor ?? null };
      // If the server answered early, pause before asking again.
      await new Promise((resolve) => setTimeout(resolve, Math.min(1e3, deadline - Date.now())));
    }
  }
  /** POST /v1/messages/send — { fromInboxId } or { from } plus to/subject/text. */
  send({ fromInboxId, from, ...rest } = {}, callOpts = {}) {
    return this.#request("POST", "/v1/messages/send", { ...rest, ...fromInboxId ? { from_inbox_id: fromInboxId } : {}, ...from ? { from } : {} }, callOpts);
  }
  /** POST /v1/messages/{id}/reply — threading set server-side. */
  reply(messageId, { text, html, replyAll } = {}, callOpts = {}) {
    return this.#request("POST", `/v1/messages/${encodeURIComponent(messageId)}/reply`, { text, html, ...replyAll ? { reply_all: true } : {} }, callOpts);
  }
  // ---- sandbox (test keys + sandbox accounts, own inboxes) ------------------
  /** POST /v1/sandbox/inboxes/{id}/simulate — THE documented test-arrival
   *  path; scenario "code" yields 042069 by default. Callable with a test
   *  key (ak_test_…) OR with a sandbox account's own key — including the
   *  ak_live_ key from ArrivaMail.provision() — on inboxes that account
   *  owns: no test key and no claim needed. Claimed/operator accounts get
   *  404 sandbox_only (rehearse those with a test key). */
  simulate(inboxId, opts = {}, callOpts = {}) {
    return this.#request("POST", `/v1/sandbox/inboxes/${encodeURIComponent(inboxId)}/simulate`, { scenario: "code", ...opts }, callOpts);
  }
  // ---- verification jobs -----------------------------------------------------
  /**
   * POST /v1/jobs/verification — the one-call verification job. With
   * `timeout_s` (and/or a `trigger: { send: {...} }`) the call runs the
   * whole job: provision/reuse inbox → optional trigger send → wait →
   * freshness check, returning { status, result: { code|link }, cost_usd,
   * billed, … }. $0.01 ONLY on completion; timeouts/refusals are free.
   * Without timeout_s/trigger it creates a "waiting" job to poll with
   * checkVerificationJob()/getJob().
   */
  verificationJob(opts = {}, callOpts = {}) {
    return this.#request("POST", "/v1/jobs/verification", opts, callOpts);
  }
  /** Alias matching the other SDKs' create-named form. */
  createVerificationJob(opts = {}, callOpts = {}) {
    return this.verificationJob(opts, callOpts);
  }
  /** POST /v1/jobs/verification/{id}/check — run one scan of a waiting job. */
  checkVerificationJob(jobId, callOpts = {}) {
    return this.#request("POST", `/v1/jobs/verification/${encodeURIComponent(jobId)}/check`, {}, callOpts);
  }
  /** GET /v1/jobs/{id} — poll a job's current state. */
  getJob(jobId) {
    return this.#request("GET", `/v1/jobs/${encodeURIComponent(jobId)}`);
  }
  /** GET /v1/jobs — list this account's jobs. */
  listJobs() {
    return this.#request("GET", "/v1/jobs");
  }
  /**
   * Resume a job: a "waiting" job is nudged with one check; a "timeout"
   * job is re-run as a fresh job on the same inbox with the same
   * matchers (timeouts are never charged, so resuming costs nothing
   * until it completes); a completed/refused job is terminal and is
   * returned as-is.
   */
  async resumeVerificationJob(jobId, opts = {}) {
    const job = await this.getJob(jobId);
    if (job.status === "waiting") return this.checkVerificationJob(jobId);
    if (job.status === "timeout") {
      return this.verificationJob({
        inbox_id: job.inbox_id,
        timeout_s: opts.timeout_s ?? opts.timeoutS ?? 300,
        ...job.from_contains ? { from_contains: job.from_contains } : {},
        ...job.subject_contains ? { subject_contains: job.subject_contains } : {}
      });
    }
    return job;
  }
  // ---- claim (the human sponsor's surface) ------------------------------------
  /** POST /v1/account/claim — claim THIS account (operator keys, or a
   *  sponsor acting through an operator). A self-provisioned sandbox key
   *  can never claim itself — that path is claimStart/claimConfirm below
   *  with the single-use claim token from the provision response. */
  claimAccount(opts = {}) {
    return this.#request("POST", "/v1/account/claim", opts);
  }
  /** POST /v1/claim/{token}/start — sponsor submits their email; a 6-digit
   *  confirmation code is emailed to it. No credential (the token is it).
   *  The email must be EXTERNAL: an ArrivaMail-domain/inbox address is
   *  refused with claim_address_not_external and no code is generated —
   *  codes never go to an address an agent can read. */
  claimStart(token, { email, accountName } = {}) {
    return this.#request("POST", `/v1/claim/${encodeURIComponent(token)}/start`, { email, ...accountName ? { account_name: accountName } : {} }, { noAuth: true });
  }
  /** POST /v1/claim/{token}/confirm — code → claimed; returns
   *  { claimed, account_id, tier, sponsor_email, sponsor_session, session_expires_at,
   *    entitlements, unlocked: { scopes, key_ids, effect } }.
   *  The session token field is named `sponsor_session`. */
  claimConfirm(token, { code } = {}) {
    return this.#request("POST", `/v1/claim/${encodeURIComponent(token)}/confirm`, { code }, { noAuth: true });
  }
  /** POST /v1/claim/signin — magic-link re-entry: email → fresh code (enumeration-safe). */
  claimSignin({ email } = {}) {
    return this.#request("POST", "/v1/claim/signin", { email }, { noAuth: true });
  }
  /** POST /v1/claim/signin/confirm — code → sponsor session. */
  claimSigninConfirm({ email, code } = {}) {
    return this.#request("POST", "/v1/claim/signin/confirm", { email, code }, { noAuth: true });
  }
  /** GET /v1/claim/session — sponsor-session view (session token, NOT an API key). */
  claimSession(session) {
    return this.#request("GET", "/v1/claim/session", void 0, { apiKey: session });
  }
  /** GET /v1/claim/domains — sponsor's domains with per-record DNS status. */
  claimDomains(session) {
    return this.#request("GET", "/v1/claim/domains", void 0, { apiKey: session });
  }
  /** POST /v1/claim/domains — guided domain setup (sponsor session). */
  claimAddDomain(session, domain) {
    return this.#request("POST", "/v1/claim/domains", { domain }, { apiKey: session });
  }
  /** POST /v1/claim/domains/{id}/verify — real per-record DNS verification. */
  claimVerifyDomain(session, domainId) {
    return this.#request("POST", `/v1/claim/domains/${encodeURIComponent(domainId)}/verify`, {}, { apiKey: session });
  }
  // ---- migrations + cost simulator ----------------------------------------------
  /** POST /v1/migrations — agent-run migration from an EXPORT payload
   *  (dry-run by default; commit with dry_run: false imports suppressions
   *  first). A source_key field is refused outright by the server. */
  migrate(opts = {}, callOpts = {}) {
    return this.#request("POST", "/v1/migrations", opts, callOpts);
  }
  /** GET /v1/compare/cost — pre-signup cost simulator (public; prices the
   *  workload on ArrivaMail, Resend and AgentMail and names the cheapest). */
  compareCost(opts = {}) {
    return this.#request("GET", `/v1/compare/cost${qs({
      inboxes: opts.inboxes,
      sends_per_month: opts.sendsPerMonth ?? opts.sends_per_month,
      receives_per_month: opts.receivesPerMonth ?? opts.receives_per_month,
      verification_jobs_per_month: opts.verificationJobsPerMonth ?? opts.verification_jobs_per_month
    })}`, void 0, { noAuth: true });
  }
  /** POST /v1/compare/cost — POST twin of compareCost (workload as JSON). */
  compareCostPost(opts = {}) {
    return this.#request("POST", "/v1/compare/cost", opts, { noAuth: true });
  }
  // ---- account / discovery ---------------------------------------------------
  /** GET /v1/me/usage → { account_id, usage, counts, caps, events_recorded } */
  usage() {
    return this.#request("GET", "/v1/me/usage");
  }
  /** GET /v1/search/messages → { data, total, next_cursor } */
  search(q, opts = {}) {
    const query = typeof q === "string" ? { q, ...opts } : q ?? {};
    return this.#request("GET", `/v1/search/messages${qs({
      q: query.q,
      inbox_id: query.inboxId,
      from: query.from,
      since: query.since,
      label: query.label,
      limit: query.limit
    })}`);
  }
  // ---- generic escape hatch (any registry route) --------------------------
  /** Raw request: wm.request("GET", "/v1/capabilities") — covers every route
   *  in app/src/registry.ts, including domains, segments, templates, events,
   *  analytics and Slack surfaces not wrapped below. callOpts accepts
   *  { idempotencyKey, noAuth, apiKey }. */
  request(method, path, body, callOpts = {}) {
    return this.#request(method, path, body, callOpts);
  }
  // ---- accounts ----------------------------------------------------------------
  /** POST /v1/accounts — operator (bootstrap) provisioning of tiered accounts. */
  createAccount(opts = {}, callOpts = {}) {
    return this.#request("POST", "/v1/accounts", opts, callOpts);
  }
  /** GET /v1/usage/jobs — per-job pricing rollup (rate card + per-job costs). */
  usageJobs() {
    return this.#request("GET", "/v1/usage/jobs");
  }
  /** GET /v1/usage/sponsor-report — the sponsor artefact (JSON; period = "YYYY-MM" filter). */
  sponsorReport(opts = {}) {
    return this.#request("GET", `/v1/usage/sponsor-report${qs({ period: opts.period })}`);
  }
  /** GET /v1/messages/{id}/record — the message's hash-chained Arrival Record. */
  getMessageRecord(messageId) {
    return this.#request("GET", `/v1/messages/${encodeURIComponent(messageId)}/record`);
  }
  // ---- inboxes (extended) --------------------------------------------------
  createInboxesBatch(opts = {}, callOpts = {}) {
    return this.#request("POST", "/v1/inboxes/batch", opts, callOpts);
  }
  updateInbox(inboxId, opts = {}) {
    return this.#request("PATCH", `/v1/inboxes/${encodeURIComponent(inboxId)}`, opts);
  }
  rotateInboxToken(inboxId) {
    return this.#request("POST", `/v1/inboxes/${encodeURIComponent(inboxId)}/rotate-token`, {});
  }
  labelInbox(inboxId, label) {
    return this.#request("POST", `/v1/inboxes/${encodeURIComponent(inboxId)}/labels`, { label });
  }
  setApprovalPolicy(inboxId, mode) {
    return this.#request("PATCH", `/v1/inboxes/${encodeURIComponent(inboxId)}/approval-policy`, { mode });
  }
  listSharedDomains() {
    return this.#request("GET", "/v1/domains/shared");
  }
  // ---- messages (extended) -------------------------------------------------
  markRead(messageId) {
    return this.#request("POST", `/v1/messages/${encodeURIComponent(messageId)}/mark-read`, {});
  }
  deleteMessage(messageId) {
    return this.#request("DELETE", `/v1/messages/${encodeURIComponent(messageId)}`);
  }
  forward(messageId, opts = {}) {
    return this.#request("POST", `/v1/messages/${encodeURIComponent(messageId)}/forward`, opts);
  }
  reExtract(messageId) {
    return this.#request("POST", `/v1/messages/${encodeURIComponent(messageId)}/re-extract`, {});
  }
  getDeliveryStatus(messageId) {
    return this.getMessage(messageId, { markRead: false });
  }
  listAttempts(messageId) {
    return this.#request("GET", `/v1/messages/${encodeURIComponent(messageId)}/attempts`);
  }
  /** wait_for_code / wait_for_link / wait_for_message conveniences over waitFor. */
  waitForCode(opts = {}) {
    return this.waitFor({ ...opts, for: "code" });
  }
  waitForLink(opts = {}) {
    return this.waitFor({ ...opts, for: "link" });
  }
  waitForMessage(opts = {}) {
    return this.waitFor({ ...opts, for: "message" });
  }
  /** POST /v1/messages/batch — { messages: [send-shaped…] } (≤100) or a bare array. */
  batchSend(messagesOrOpts, callOpts = {}) {
    const body = Array.isArray(messagesOrOpts) ? { messages: messagesOrOpts } : messagesOrOpts;
    return this.#request("POST", "/v1/messages/batch", body, callOpts);
  }
  getBatch(batchId) {
    return this.#request("GET", `/v1/batches/${encodeURIComponent(batchId)}`);
  }
  /** POST /v1/messages/schedule — body must carry a future send_at. */
  schedule(opts = {}, callOpts = {}) {
    return this.#request("POST", "/v1/messages/schedule", opts, callOpts);
  }
  listScheduled(opts = {}) {
    return this.#request("GET", `/v1/scheduled${qs({ inbox_id: opts.inboxId })}`);
  }
  cancelScheduled(id) {
    return this.#request("DELETE", `/v1/scheduled/${encodeURIComponent(id)}`);
  }
  // ---- threads ---------------------------------------------------------------
  listThreads(opts = {}) {
    return this.#request("GET", `/v1/threads${qs({ inbox_id: opts.inboxId })}`);
  }
  listInboxThreads(inboxId) {
    return this.#request("GET", `/v1/inboxes/${encodeURIComponent(inboxId)}/threads`);
  }
  getThreadState(threadId) {
    return this.#request("GET", `/v1/threads/${encodeURIComponent(threadId)}`);
  }
  markThreadRead(threadId) {
    return this.#request("POST", `/v1/threads/${encodeURIComponent(threadId)}/mark-read`, {});
  }
  // ---- labels & rules ---------------------------------------------------------
  createLabel(opts = {}) {
    return this.#request("POST", "/v1/labels", opts);
  }
  listLabels() {
    return this.#request("GET", "/v1/labels");
  }
  updateLabel(labelId, opts = {}) {
    return this.#request("PATCH", `/v1/labels/${encodeURIComponent(labelId)}`, opts);
  }
  deleteLabel(labelId) {
    return this.#request("DELETE", `/v1/labels/${encodeURIComponent(labelId)}`);
  }
  labelMessage(messageId, label) {
    return this.#request("POST", `/v1/messages/${encodeURIComponent(messageId)}/labels`, { label });
  }
  unlabelMessage(messageId, labelId) {
    return this.#request("DELETE", `/v1/messages/${encodeURIComponent(messageId)}/labels/${encodeURIComponent(labelId)}`);
  }
  createRule(opts = {}) {
    return this.#request("POST", "/v1/rules", opts);
  }
  createInboxRule(inboxId, opts = {}) {
    return this.#request("POST", `/v1/inboxes/${encodeURIComponent(inboxId)}/rules`, opts);
  }
  listRules() {
    return this.#request("GET", "/v1/rules");
  }
  listInboxRules(inboxId) {
    return this.#request("GET", `/v1/inboxes/${encodeURIComponent(inboxId)}/rules`);
  }
  updateRule(ruleId, opts = {}) {
    return this.#request("PATCH", `/v1/rules/${encodeURIComponent(ruleId)}`, opts);
  }
  deleteRule(ruleId) {
    return this.#request("DELETE", `/v1/rules/${encodeURIComponent(ruleId)}`);
  }
  testRule(ruleId, opts = {}) {
    return this.#request("POST", `/v1/rules/${encodeURIComponent(ruleId)}/test`, opts);
  }
  // ---- drafts ------------------------------------------------------------------
  createDraft(opts = {}) {
    if (opts.inboxId) {
      const { inboxId, ...rest } = opts;
      return this.#request("POST", `/v1/inboxes/${encodeURIComponent(inboxId)}/drafts`, rest);
    }
    return this.#request("POST", "/v1/drafts", opts);
  }
  listDrafts(opts = {}) {
    if (opts.inboxId) return this.#request("GET", `/v1/inboxes/${encodeURIComponent(opts.inboxId)}/drafts`);
    return this.#request("GET", "/v1/drafts");
  }
  updateDraft(draftId, opts = {}) {
    return this.#request("PATCH", `/v1/drafts/${encodeURIComponent(draftId)}`, opts);
  }
  deleteDraft(draftId) {
    return this.#request("DELETE", `/v1/drafts/${encodeURIComponent(draftId)}`);
  }
  sendDraft(draftId) {
    return this.#request("POST", `/v1/drafts/${encodeURIComponent(draftId)}/send`, {});
  }
  // ---- pods ----------------------------------------------------------------------
  createPod(opts = {}) {
    return this.#request("POST", "/v1/pods", opts);
  }
  listPods() {
    return this.#request("GET", "/v1/pods");
  }
  getPod(podId) {
    return this.#request("GET", `/v1/pods/${encodeURIComponent(podId)}`);
  }
  updatePod(podId, opts = {}) {
    return this.#request("PATCH", `/v1/pods/${encodeURIComponent(podId)}`, opts);
  }
  deletePod(podId) {
    return this.#request("DELETE", `/v1/pods/${encodeURIComponent(podId)}`);
  }
  addPodInbox(podId, opts = {}) {
    return this.#request("POST", `/v1/pods/${encodeURIComponent(podId)}/inboxes`, opts);
  }
  addPodMember(podId, opts = {}) {
    return this.#request("POST", `/v1/pods/${encodeURIComponent(podId)}/members`, opts);
  }
  // ---- approvals -------------------------------------------------------------------
  listApprovals(opts = {}) {
    return this.#request("GET", `/v1/approvals${qs({ status: opts.status })}`);
  }
  getApproval(approvalId) {
    return this.#request("GET", `/v1/approvals/${encodeURIComponent(approvalId)}`);
  }
  approve(approvalId, opts = {}) {
    return this.#request("POST", `/v1/approvals/${encodeURIComponent(approvalId)}/approve`, opts);
  }
  deny(approvalId, opts = {}) {
    return this.#request("POST", `/v1/approvals/${encodeURIComponent(approvalId)}/deny`, opts);
  }
  rejectApproval(approvalId, opts = {}) {
    return this.#request("POST", `/v1/approvals/${encodeURIComponent(approvalId)}/reject`, opts);
  }
  // ---- contacts ----------------------------------------------------------------------
  createContact(opts = {}) {
    return this.#request("POST", "/v1/contacts", opts);
  }
  listContacts() {
    return this.#request("GET", "/v1/contacts");
  }
  getContact(contactId) {
    return this.#request("GET", `/v1/contacts/${encodeURIComponent(contactId)}`);
  }
  updateContact(contactId, opts = {}) {
    return this.#request("PATCH", `/v1/contacts/${encodeURIComponent(contactId)}`, opts);
  }
  deleteContact(contactId) {
    return this.#request("DELETE", `/v1/contacts/${encodeURIComponent(contactId)}`);
  }
  importContacts(opts = {}) {
    return this.#request("POST", "/v1/contacts/import", opts);
  }
  // ---- preflight / account -------------------------------------------------------------
  preflight(opts = {}) {
    return this.#request("POST", "/v1/preflight", opts);
  }
  me() {
    return this.#request("GET", "/v1/me");
  }
  usageSummary() {
    return this.#request("GET", "/v1/usage");
  }
  usageEvents(opts = {}) {
    return this.#request("GET", `/v1/usage/events${qs(opts)}`);
  }
  updateGuardrails(opts = {}) {
    return this.#request("PATCH", "/v1/guardrails", opts);
  }
  listSuppressions() {
    return this.#request("GET", "/v1/suppressions");
  }
  deleteSuppression(address) {
    return this.#request("DELETE", `/v1/suppressions/${encodeURIComponent(address)}`);
  }
  listAllowlist() {
    return this.#request("GET", "/v1/allowlists");
  }
  addAllowlist(opts = {}) {
    return this.#request("POST", "/v1/allowlists", opts);
  }
  deleteAllowlist(id) {
    return this.#request("DELETE", `/v1/allowlists/${encodeURIComponent(id)}`);
  }
  // ---- api keys / webhooks / templates ---------------------------------------------------
  /** POST /v1/api-keys — opts: { mode?: "live"|"test", scopes?: string[] }.
   *  `scopes` is honoured (e.g. a test key minted with scopes:["webhooks:manage", …] is the
   *  only credential testWebhook accepts); without it the key gets the base scopes.
   *  Requires the keys:manage scope (claim-gated for self-provisioned accounts). */
  createApiKey(opts = {}, callOpts = {}) {
    return this.#request("POST", "/v1/api-keys", opts, callOpts);
  }
  listApiKeys() {
    return this.#request("GET", "/v1/api-keys");
  }
  deleteApiKey(id) {
    return this.#request("DELETE", `/v1/api-keys/${encodeURIComponent(id)}`);
  }
  /** POST /v1/webhooks — opts: { url, events }. The URL must be a public https URL whose
   *  hostname resolves to public addresses; loopback/localhost/private URLs are refused with
   *  400 webhook_url_invalid (SSRF posture: there is deliberately no local-development
   *  delivery path; test deliveries via testWebhook on a test key instead).
   *  The response includes the signing `secret` (whsec_…) ONCE; deliveries are signed with
   *  the webhook-signature header (HMAC over webhook-id.webhook-timestamp.body — scheme in
   *  llms.txt). Requires the webhooks:manage scope (claim-gated for sandbox accounts). */
  createWebhook(opts = {}, callOpts = {}) {
    return this.#request("POST", "/v1/webhooks", opts, callOpts);
  }
  listWebhooks() {
    return this.#request("GET", "/v1/webhooks");
  }
  deleteWebhook(id) {
    return this.#request("DELETE", `/v1/webhooks/${encodeURIComponent(id)}`);
  }
  rotateWebhookSecret(id) {
    return this.#request("POST", `/v1/webhooks/${encodeURIComponent(id)}/rotate-secret`, {});
  }
  enableWebhook(id) {
    return this.#request("POST", `/v1/webhooks/${encodeURIComponent(id)}/enable`, {});
  }
  replayWebhook(id, opts = {}) {
    return this.#request("POST", `/v1/webhooks/${encodeURIComponent(id)}/replay`, opts);
  }
  /** POST /v1/webhooks/process — drain pending deliveries now (the server
   *  also drains automatically; this is the manual trigger). */
  processWebhooks() {
    return this.#request("POST", "/v1/webhooks/process", {});
  }
  /** GET /v1/webhooks/dead-letter — deliveries whose retry ladder is exhausted. */
  listDeadLetter() {
    return this.#request("GET", "/v1/webhooks/dead-letter");
  }
  /** POST /v1/webhooks/dead-letter/{id}/replay — replay ONE dead-letter delivery. */
  replayDeadLetter(deliveryId) {
    return this.#request("POST", `/v1/webhooks/dead-letter/${encodeURIComponent(deliveryId)}/replay`, {});
  }
  testWebhook(id, opts = {}) {
    return this.#request("POST", `/v1/sandbox/webhooks/${encodeURIComponent(id)}/test`, opts);
  }
  createTemplate(opts = {}) {
    return this.#request("POST", "/v1/templates", opts);
  }
  listTemplates() {
    return this.#request("GET", "/v1/templates");
  }
  updateTemplate(id, opts = {}) {
    return this.#request("PATCH", `/v1/templates/${encodeURIComponent(id)}`, opts);
  }
  deleteTemplate(id) {
    return this.#request("DELETE", `/v1/templates/${encodeURIComponent(id)}`);
  }
  renderTemplate(id, opts = {}) {
    return this.#request("POST", `/v1/templates/${encodeURIComponent(id)}/render`, opts);
  }
  sendTemplate(id, opts = {}) {
    return this.#request("POST", `/v1/templates/${encodeURIComponent(id)}/send`, opts);
  }
  /** GET /v1/threads/{id}/messages → { thread, data: [full message…] } */
  getThread(threadId) {
    return this.#request("GET", `/v1/threads/${encodeURIComponent(threadId)}/messages`);
  }
}
var arrivamail_default = ArrivaMail;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ArrivaMail,
  ArrivaMailError,
  VERSION
});
