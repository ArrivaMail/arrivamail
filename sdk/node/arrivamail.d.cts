// Hand-written type declarations for arrivamail.mjs (dependency-free).

export interface ArrivaMailErrorOptions {
  status?: number;
  code?: string;
  message?: string;
  nextAction?: string | null;
  requestId?: string | null;
  details?: unknown;
}

export class ArrivaMailError extends Error {
  constructor(opts?: ArrivaMailErrorOptions);
  status: number;
  code: string;
  nextAction: string | null;
  next_action: string | null;
  requestId: string | null;
  request_id: string | null;
  details?: unknown;
}

export interface ArrivaMailOptions {
  /** The only required input — or set ARRIVAMAIL_API_KEY and omit it. */
  apiKey?: string;
  /** API host root (paths include /v1). Default https://api.arrivamail.com (ARRIVAMAIL_BASE_URL overrides) */
  baseUrl?: string;
  fetchFn?: typeof fetch; timeoutMs?: number;
}

export interface Inbox {
  id: string;
  address: string;
  inbox_token?: string;
  label: string | null;
  labels: string[];
  persistent: boolean;
  expires_at: string | null;
  pod_id: string | null;
  created_at: string;
  send_enabled: boolean;
  receive_enabled: boolean;
  unread: number;
  total: number;
}

export interface CreateInboxOptions {
  local_part?: string;
  domain?: string;
  label?: string;
  labels?: string[];
  ttl_hours?: number;
  persistent?: boolean;
}

export interface MessageSummary {
  id: string;
  inbox_id: string;
  direction: "inbound" | "outbound";
  status: string;
  from: { address: string; name: string | null };
  to: string[];
  subject: string;
  snippet: string;
  extracted: Record<string, any>;
  labels: string[];
  has_attachments: boolean;
  thread_id: string | null;
  received_at: string;
  read_at: string | null;
  created_at: string;
}

export interface Message extends MessageSummary {
  text: string | null;
  html_sanitised: string | null;
  attachments: Array<Record<string, any>>;
  tags: Record<string, string>;
  message_id_header: string;
  in_reply_to: string | null;
  send_at: string | null;
  failure_reason: string | null;
  events: Array<{ type: string; at: string; detail: any }>;
}

export interface WaitResult {
  status: "matched" | "timeout";
  waited_ms: number;
  for: string;
  message?: Message;
  code?: string;
  links?: Array<Record<string, any>>;
  invoice?: Record<string, any>;
  tracking?: Array<Record<string, any>>;
  calendar?: Record<string, any>;
  cursor?: string | null;
  retry_after_ms?: number;
}

export interface WaitForOptions {
  inboxId: string;
  /** "message" | "code" | "link" | "reply" | "invoice" | "tracking" | "event" */
  for?: string;
  /** Total wait in seconds (the client loops over the server's 120s hold). */
  timeout?: number;
  fromContains?: string;
  subjectContains?: string;
  since?: string;
}

export interface SendOptions {
  fromInboxId?: string;
  from?: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject?: string;
  text?: string;
  html?: string;
  tags?: Record<string, string>;
  labels?: string[];
  send_at?: string;
}

export interface SendResult {
  id: string;
  status: string;
  from: string;
  to: string[];
  created_at: string;
  approval_id?: string;
  recipient?: string;
  send_at?: string;
}

export interface SimulateOptions {
  scenario?: "code" | "link" | "reply" | "custom" | "thread" | "invoice" | "calendar" | "tracking" | "approval";
  from?: string;
  subject?: string;
  text?: string;
  html?: string;
  code?: string;
  seed?: string | number;
}

export interface Usage {
  account_id: string;
  usage: Record<string, number>;
  counts: { inboxes: number; messages: number };
  caps: { send_per_day: number };
  events_recorded: number;
}

export interface SearchOptions {
  inboxId?: string;
  from?: string;
  since?: string;
  label?: string;
  limit?: number;
}

/** Per-call options: idempotencyKey is sent as the Idempotency-Key header
 * (the server replays the stored response for a retry with the same key
 * and body; a different body under the same key is a 409). */
export interface CallOpts {
  idempotencyKey?: string;
  noAuth?: boolean;
  apiKey?: string;
}

export interface Entitlements {
  tier: string;
  platform_usd_month: number;
  inboxes_included: number | null;
  inbox_overage_usd: number | null;
  sends_per_day: number | null;
  receives: string;
  free_verification_jobs_per_month: number;
  free_verification_jobs_used_this_month: number;
  free_verification_jobs_remaining: number;
  free_emails_per_month: number;
  byo_domains_included: number | null;
  retention_days: number | null;
}

export interface ProvisionResponse {
  account_id: string;
  api_key: string;
  key_id: string;
  scopes: string[];
  tier: string;
  mode: string;
  expires_at: string;
  entitlements: Entitlements;
  inbox: Inbox | null;
  first_job: { description: string; curl: string; node: string; python: string };
  claim_url: string;
  claim: { by: string; url: string; token_expires_at: string; note: string };
  next_actions: Array<Record<string, any>>;
  next_action: string;
}

export interface VerificationJobOptions {
  inbox_id?: string;
  service?: string;
  service_hint?: string;
  from_contains?: string;
  subject_contains?: string;
  /** 1..300 — with timeout_s (or a trigger) the call runs the job end-to-end. */
  timeout_s?: number;
  budget_cap_usd?: number;
  trigger?: { send: { to: string | string[]; subject?: string; text?: string; html?: string } };
}

export interface Job {
  id: string;
  job_id: string;
  kind: string;
  status: "waiting" | "completed" | "refused" | "timeout";
  inbox_id: string;
  service: string | null;
  service_hint: string | null;
  from_contains: string | null;
  subject_contains: string | null;
  attempts: number;
  ledger: Array<Record<string, any>>;
  attempt_ledger: Array<Record<string, any>>;
  result: { code?: string; link?: string; message_id?: string; confidence?: number } | null;
  confidence: number | null;
  cost_usd: number;
  billed: boolean;
  free_allowance_applied: boolean;
  freshness: { message_received_at: string; message_age_s: number; stale: boolean } | null;
  refusal_reason: string | null;
  trigger_message_id: string | null;
  free_verification_jobs_remaining?: number;
  next_action?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Webhook {
  id: string;
  url: string;
  events: string[];
  status: string;
}

export class ArrivaMail {
  constructor(opts: ArrivaMailOptions);
  apiKey: string;
  baseUrl: string;
  /** Step 0 of the golden path: provision a sandbox account with NO credential. */
  static provision(opts?: { baseUrl?: string; name?: string; fetchFn?: typeof fetch }): Promise<ProvisionResponse>;
  provisionSandbox(opts?: { name?: string }): Promise<ProvisionResponse>;
  createInbox(opts?: CreateInboxOptions, callOpts?: CallOpts): Promise<Inbox>;
  listInboxes(): Promise<{ data: Inbox[]; next_cursor: string | null }>;
  getInbox(inboxId: string): Promise<Inbox>;
  deleteInbox(inboxId: string): Promise<{ deleted: boolean }>;
  listMessages(inboxId: string, opts?: { direction?: string; unread?: boolean; label?: string; fromContains?: string; subjectContains?: string; q?: string; limit?: number; includeHeld?: boolean }): Promise<{ data: MessageSummary[]; next_cursor: string | null; total: number }>;
  getMessage(messageId: string, opts?: { markRead?: boolean }): Promise<Message>;
  waitFor(opts: WaitForOptions): Promise<WaitResult>;
  send(opts: SendOptions, callOpts?: CallOpts): Promise<SendResult>;
  reply(messageId: string, opts: { text?: string; html?: string; replyAll?: boolean }, callOpts?: CallOpts): Promise<SendResult>;
  simulate(inboxId: string, opts?: SimulateOptions, callOpts?: CallOpts): Promise<{ scenario: string; message_ids: string[]; message_id: string | null; ses_calls: number }>;
  // Verification jobs (create / poll / resume)
  verificationJob(opts?: VerificationJobOptions, callOpts?: CallOpts): Promise<Job>;
  createVerificationJob(opts?: VerificationJobOptions, callOpts?: CallOpts): Promise<Job>;
  checkVerificationJob(jobId: string, callOpts?: CallOpts): Promise<Job>;
  getJob(jobId: string): Promise<Job>;
  listJobs(): Promise<{ data: Job[]; total: number }>;
  resumeVerificationJob(jobId: string, opts?: { timeout_s?: number; timeoutS?: number }): Promise<Job>;
  // Claim (human sponsor surface)
  claimAccount(opts?: Record<string, any>): Promise<any>;
  claimStart(token: string, opts: { email: string; accountName?: string }): Promise<any>;
  claimConfirm(token: string, opts: { code: string }): Promise<any>;
  claimSignin(opts: { email: string }): Promise<any>;
  claimSigninConfirm(opts: { email: string; code: string }): Promise<any>;
  claimSession(session: string): Promise<any>;
  claimDomains(session: string): Promise<any>;
  claimAddDomain(session: string, domain: string): Promise<any>;
  claimVerifyDomain(session: string, domainId: string): Promise<any>;
  // Migrations + cost simulator
  migrate(opts: Record<string, any>, callOpts?: CallOpts): Promise<any>;
  compareCost(opts?: { inboxes?: number; sendsPerMonth?: number; sends_per_month?: number; receivesPerMonth?: number; receives_per_month?: number; verificationJobsPerMonth?: number; verification_jobs_per_month?: number }): Promise<any>;
  compareCostPost(opts?: Record<string, any>): Promise<any>;
  // Accounts / usage artefacts
  createAccount(opts?: Record<string, any>, callOpts?: CallOpts): Promise<any>;
  usageJobs(): Promise<any>;
  sponsorReport(opts?: { period?: string }): Promise<any>;
  getMessageRecord(messageId: string): Promise<any>;
  usage(): Promise<Usage>;
  search(q: string, opts?: SearchOptions): Promise<{ data: MessageSummary[]; total: number; next_cursor: string | null }>;
  search(opts: { q: string } & SearchOptions): Promise<{ data: MessageSummary[]; total: number; next_cursor: string | null }>;
  getThread(threadId: string): Promise<{ thread: Record<string, any>; data: Message[] }>;

  // Extended surface (Lane 5) — bodies are pass-through JSON objects matching
  // the REST shapes in app/openapi.json; responses are the server's JSON.
  request(method: string, path: string, body?: unknown, callOpts?: CallOpts): Promise<any>;
  createInboxesBatch(opts?: Record<string, any>, callOpts?: CallOpts): Promise<any>;
  updateInbox(inboxId: string, opts?: Record<string, any>): Promise<Inbox>;
  rotateInboxToken(inboxId: string): Promise<{ id: string; inbox_token: string }>;
  labelInbox(inboxId: string, label: string): Promise<Inbox>;
  setApprovalPolicy(inboxId: string, mode: string): Promise<any>;
  listSharedDomains(): Promise<any>;
  markRead(messageId: string): Promise<any>;
  deleteMessage(messageId: string): Promise<{ deleted: boolean }>;
  forward(messageId: string, opts?: Record<string, any>): Promise<SendResult>;
  reExtract(messageId: string): Promise<any>;
  getDeliveryStatus(messageId: string): Promise<Message>;
  listAttempts(messageId: string): Promise<any>;
  waitForCode(opts: Omit<WaitForOptions, "for">): Promise<WaitResult>;
  waitForLink(opts: Omit<WaitForOptions, "for">): Promise<WaitResult>;
  waitForMessage(opts: Omit<WaitForOptions, "for">): Promise<WaitResult>;
  batchSend(messagesOrOpts: any[] | Record<string, any>, callOpts?: CallOpts): Promise<any>;
  getBatch(batchId: string): Promise<any>;
  schedule(opts: Record<string, any>, callOpts?: CallOpts): Promise<SendResult>;
  listScheduled(opts?: { inboxId?: string }): Promise<{ data: any[] }>;
  cancelScheduled(id: string): Promise<{ id: string; status: string }>;
  listThreads(opts?: { inboxId?: string }): Promise<{ data: any[] }>;
  listInboxThreads(inboxId: string): Promise<{ data: any[] }>;
  getThreadState(threadId: string): Promise<any>;
  markThreadRead(threadId: string): Promise<any>;
  createLabel(opts: Record<string, any>): Promise<any>;
  listLabels(): Promise<{ data: any[] }>;
  updateLabel(labelId: string, opts?: Record<string, any>): Promise<any>;
  deleteLabel(labelId: string): Promise<{ deleted: boolean }>;
  labelMessage(messageId: string, label: string): Promise<any>;
  unlabelMessage(messageId: string, labelId: string): Promise<any>;
  createRule(opts: Record<string, any>): Promise<any>;
  createInboxRule(inboxId: string, opts: Record<string, any>): Promise<any>;
  listRules(): Promise<{ data: any[] }>;
  listInboxRules(inboxId: string): Promise<{ data: any[] }>;
  updateRule(ruleId: string, opts?: Record<string, any>): Promise<any>;
  deleteRule(ruleId: string): Promise<{ deleted: boolean }>;
  testRule(ruleId: string, opts?: Record<string, any>): Promise<{ rule_id: string; would_match: boolean; would_act: any }>;
  createDraft(opts: Record<string, any> & { inboxId?: string }): Promise<any>;
  listDrafts(opts?: { inboxId?: string }): Promise<{ data: any[] }>;
  updateDraft(draftId: string, opts?: Record<string, any>): Promise<any>;
  deleteDraft(draftId: string): Promise<{ deleted: boolean }>;
  sendDraft(draftId: string): Promise<SendResult>;
  createPod(opts?: Record<string, any>): Promise<any>;
  listPods(): Promise<{ data: any[] }>;
  getPod(podId: string): Promise<any>;
  updatePod(podId: string, opts?: Record<string, any>): Promise<any>;
  deletePod(podId: string): Promise<{ deleted: boolean }>;
  addPodInbox(podId: string, opts?: Record<string, any>): Promise<any>;
  addPodMember(podId: string, opts?: Record<string, any>): Promise<any>;
  listApprovals(opts?: { status?: string }): Promise<{ data: any[] }>;
  getApproval(approvalId: string): Promise<any>;
  approve(approvalId: string, opts?: Record<string, any>): Promise<any>;
  deny(approvalId: string, opts?: Record<string, any>): Promise<any>;
  rejectApproval(approvalId: string, opts?: Record<string, any>): Promise<any>;
  createContact(opts: Record<string, any>): Promise<any>;
  listContacts(): Promise<{ data: any[] }>;
  getContact(contactId: string): Promise<any>;
  updateContact(contactId: string, opts?: Record<string, any>): Promise<any>;
  deleteContact(contactId: string): Promise<{ deleted: boolean }>;
  importContacts(opts: Record<string, any>): Promise<any>;
  preflight(opts: Record<string, any>): Promise<any>;
  me(): Promise<any>;
  usageSummary(): Promise<any>;
  usageEvents(opts?: Record<string, any>): Promise<any>;
  updateGuardrails(opts: Record<string, any>): Promise<any>;
  listSuppressions(): Promise<{ data: any[] }>;
  deleteSuppression(address: string): Promise<any>;
  listAllowlist(): Promise<{ data: any[] }>;
  addAllowlist(opts: Record<string, any>): Promise<any>;
  deleteAllowlist(id: string): Promise<any>;
  createApiKey(opts?: Record<string, any>, callOpts?: CallOpts): Promise<any>;
  listApiKeys(): Promise<{ data: any[] }>;
  deleteApiKey(id: string): Promise<any>;
  createWebhook(opts: Record<string, any>, callOpts?: CallOpts): Promise<{ id: string; url: string; events: string[]; secret: string; status: string }>;
  listWebhooks(): Promise<{ data: Webhook[] }>;
  deleteWebhook(id: string): Promise<{ deleted: boolean }>;
  rotateWebhookSecret(id: string): Promise<{ id: string; secret: string }>;
  enableWebhook(id: string): Promise<{ id: string; status: string }>;
  replayWebhook(id: string, opts?: Record<string, any>): Promise<any>;
  processWebhooks(): Promise<any>;
  listDeadLetter(): Promise<{ data: any[]; total: number }>;
  replayDeadLetter(deliveryId: string): Promise<any>;
  testWebhook(id: string, opts?: Record<string, any>): Promise<any>;
  createTemplate(opts: Record<string, any>): Promise<any>;
  listTemplates(): Promise<{ data: any[] }>;
  updateTemplate(id: string, opts?: Record<string, any>): Promise<any>;
  deleteTemplate(id: string): Promise<{ deleted: boolean }>;
  renderTemplate(id: string, opts?: Record<string, any>): Promise<any>;
  sendTemplate(id: string, opts?: Record<string, any>): Promise<any>;
}

export default ArrivaMail;

export const VERSION: string;
