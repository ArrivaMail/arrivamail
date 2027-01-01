package com.arrivamail;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * ArrivaMail Java client -- thin, idiomatic, dependency-free (Java 17+,
 * {@code java.net.http} only). Mirrors the shared SDK contract
 * ({@code sdk/SDK_CONTRACT.md}) and the Node/Python reference clients:
 * an agent switching languages changes only syntax, never semantics.
 *
 * <pre>{@code
 * ArrivaMail wm = ArrivaMail.builder().apiKey(System.getenv("ARRIVAMAIL_API_KEY")).build();
 * Inbox inbox = wm.createInbox();                                   // call 1
 * // ... use inbox.address() in a third-party signup ...
 * WaitResult r = wm.waitForCode(inbox.id());                        // call 2
 * String code = r.code();
 * }</pre>
 *
 * <p>Configuration: {@code apiKey} / {@code baseUrl} via the builder, with
 * {@code ARRIVAMAIL_API_KEY} / {@code ARRIVAMAIL_BASE_URL} environment fallbacks.
 * Default base URL is {@code https://api.arrivamail.com} (paths already
 * include {@code /v1}; a trailing {@code /} is stripped).
 *
 * <p>Most methods return the decoded JSON body as {@code Map<String,Object>};
 * inbox creation/reads return the typed {@link Inbox} record and waits return
 * {@link WaitResult}. All failures throw {@link ArrivaMailException} -- never a
 * raw HTTP error.
 */
public final class ArrivaMail {

    public static final String DEFAULT_BASE_URL = "https://api.arrivamail.com";

    private final String apiKey;
    private final String baseUrl;
    private final HttpClient http;

    /**
     * Per inbox created by this client: the instant after which mail is new.
     * Starts at creation and moves to each message a wait returns, so a code
     * that lands before the wait begins is never missed and a code already
     * returned is never returned twice.
     */
    private final Map<String, String> marks = new java.util.concurrent.ConcurrentHashMap<>();

    private void mark(String inboxId, String at) {
        if (inboxId == null || at == null) return;
        if (marks.size() >= 10_000) marks.clear();
        marks.put(inboxId, at);
    }

    private ArrivaMail(Builder b) {
        String key = b.apiKey != null ? b.apiKey : System.getenv("ARRIVAMAIL_API_KEY");
        if (key == null || key.isBlank()) throw ArrivaMailException.missingApiKey();
        this.apiKey = key;
        String url = b.baseUrl != null ? b.baseUrl : System.getenv("ARRIVAMAIL_BASE_URL");
        if (url == null || url.isBlank()) url = DEFAULT_BASE_URL;
        this.baseUrl = url.replaceAll("/+$", "");
        if (!isSecure(this.baseUrl)) {
            throw new ArrivaMailException(0, "insecure_base_url",
                    "ArrivaMail: baseUrl must use https (plain http is accepted only for localhost), so an API key is never sent unencrypted.",
                    "Use https://api.arrivamail.com.", null, null);
        }
        this.http = b.httpClient != null ? b.httpClient
                : HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
                        // The API never redirects; a 3xx is an error.
                        .followRedirects(HttpClient.Redirect.NEVER)
                        // A local http server may not accept the h2c upgrade offer.
                        .version(url.startsWith("http:") ? HttpClient.Version.HTTP_1_1 : HttpClient.Version.HTTP_2)
                        .build();
    }

    /** Client version, sent in the User-Agent header. */
    public static final String VERSION = "0.2.1";

    private static boolean isSecure(String raw) {
        try {
            URI u = URI.create(raw);
            String h = u.getHost();
            if (h == null) return false;
            boolean local = h.equals("localhost") || h.equals("127.0.0.1") || h.equals("[::1]");
            return "https".equalsIgnoreCase(u.getScheme()) || ("http".equalsIgnoreCase(u.getScheme()) && local);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    public static Builder builder() { return new Builder(); }

    /** Convenience: key (and optionally base URL) from the environment only. */
    public static ArrivaMail fromEnv() { return builder().build(); }

    public static final class Builder {
        private String apiKey;
        private String baseUrl;
        private HttpClient httpClient;

        public Builder apiKey(String apiKey) { this.apiKey = apiKey; return this; }
        public Builder baseUrl(String baseUrl) { this.baseUrl = baseUrl; return this; }
        /** Inject a pre-configured HttpClient (timeouts, proxy, tests). Optional. */
        public Builder httpClient(HttpClient httpClient) { this.httpClient = httpClient; return this; }
        public ArrivaMail build() { return new ArrivaMail(this); }
    }

    public String baseUrl() { return baseUrl; }

    // ------------------------------------------------------------ transport

    /**
     * Generic escape hatch: any method + path in the registry
     * (e.g. {@code request("GET", "/v1/capabilities")}).
     */
    public Map<String, Object> request(String method, String path) {
        return request(method, path, null, null, 0);
    }

    /** Escape hatch with a JSON body. */
    public Map<String, Object> request(String method, String path, Map<String, Object> body) {
        return request(method, path, body, null, 0);
    }

    /** Escape hatch with a body and an {@code Idempotency-Key}. */
    public Map<String, Object> request(String method, String path, Map<String, Object> body,
                                       String idempotencyKey) {
        return request(method, path, body, idempotencyKey, 0);
    }

    private Map<String, Object> request(String method, String path, Map<String, Object> body,
                                        String idempotencyKey, long timeoutSeconds) {
        HttpRequest.Builder rb = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + path))
                .header("Authorization", "Bearer " + apiKey)
                .header("Accept", "application/json");
        rb.header("User-Agent", "arrivamail-java/" + VERSION);
        // Every request has a limit; 140 s outlasts the server's 120 s hold.
        rb.timeout(Duration.ofSeconds(timeoutSeconds > 0 ? timeoutSeconds : 140));
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            rb.header("Idempotency-Key", idempotencyKey);
        }
        if (body != null) {
            rb.header("Content-Type", "application/json");
            rb.method(method, HttpRequest.BodyPublishers.ofString(Json.stringify(body), StandardCharsets.UTF_8));
        } else {
            rb.method(method, HttpRequest.BodyPublishers.noBody());
        }
        HttpResponse<String> res;
        try {
            res = http.send(rb.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw ArrivaMailException.network("ArrivaMail: request to " + path + " was interrupted.");
        } catch (IOException | IllegalArgumentException e) {
            throw ArrivaMailException.network("ArrivaMail: request to " + path + " failed: " + e.getMessage());
        }
        Map<String, Object> data = Json.parseObject(res.body());
        if (res.statusCode() < 200 || res.statusCode() >= 300) {
            Map<String, Object> err = Json.map(data.get("error"));
            String code = err != null && Json.str(err, "code") != null
                    ? Json.str(err, "code") : "http_" + res.statusCode();
            String message = err != null && Json.str(err, "message") != null
                    ? Json.str(err, "message")
                    : "ArrivaMail: HTTP " + res.statusCode() + " on " + method + " " + path;
            throw new ArrivaMailException(res.statusCode(), code, message,
                    err != null ? Json.str(err, "next_action") : null,
                    err != null ? Json.str(err, "request_id") : null,
                    err != null ? Json.map(err.get("details")) : null);
        }
        return data;
    }

    // -------------------------------------------------------------- accounts

    /** POST /v1/accounts */
    public Map<String, Object> createAccount(Map<String, Object> body) {
        return createAccount(body, null);
    }

    /** POST /v1/accounts with an Idempotency-Key. */
    public Map<String, Object> createAccount(Map<String, Object> body, String idempotencyKey) {
        return request("POST", "/v1/accounts", body == null ? Map.of() : body, idempotencyKey);
    }

    // -------------------------------------------------------------- api keys

    /** POST /v1/api-keys */
    public Map<String, Object> createApiKey(Map<String, Object> body) {
        return createApiKey(body, null);
    }

    /** POST /v1/api-keys with an Idempotency-Key. */
    public Map<String, Object> createApiKey(Map<String, Object> body, String idempotencyKey) {
        return request("POST", "/v1/api-keys", body == null ? Map.of() : body, idempotencyKey);
    }

    /** GET /v1/api-keys */
    public Map<String, Object> listApiKeys() { return request("GET", "/v1/api-keys"); }

    /** DELETE /v1/api-keys/{id} */
    public Map<String, Object> deleteApiKey(String id) {
        return request("DELETE", "/v1/api-keys/" + enc(id));
    }

    // --------------------------------------------------------------- inboxes

    /** POST /v1/inboxes -- the address is live immediately. */
    public Inbox createInbox() { return createInbox(null, null); }

    /** POST /v1/inboxes with options (e.g. label, domain). */
    public Inbox createInbox(Map<String, Object> body) { return createInbox(body, null); }

    /** POST /v1/inboxes with options and an Idempotency-Key. */
    public Inbox createInbox(Map<String, Object> body, String idempotencyKey) {
        Inbox inbox = Inbox.from(request("POST", "/v1/inboxes", body == null ? Map.of() : body, idempotencyKey));
        mark(inbox.id(), Json.str(inbox.raw(), "created_at"));
        return inbox;
    }

    /** GET /v1/inboxes -> { data: [inbox...], next_cursor } */
    public Map<String, Object> listInboxes() { return request("GET", "/v1/inboxes"); }

    /** GET /v1/inboxes/{id} */
    public Inbox getInbox(String inboxId) {
        return Inbox.from(request("GET", "/v1/inboxes/" + enc(inboxId)));
    }

    /** DELETE /v1/inboxes/{id} -> { deleted: true } */
    public Map<String, Object> deleteInbox(String inboxId) {
        return request("DELETE", "/v1/inboxes/" + enc(inboxId));
    }

    // -------------------------------------------------------------- messages

    /** GET /v1/inboxes/{id}/messages -> { data: [summary...], next_cursor, total } */
    public Map<String, Object> listMessages(String inboxId) { return listMessages(inboxId, null); }

    /**
     * GET /v1/inboxes/{id}/messages with filters. Recognised query keys
     * (wire names): {@code direction, unread, label, from_contains,
     * subject_contains, q, limit, include_held}.
     */
    public Map<String, Object> listMessages(String inboxId, Map<String, Object> query) {
        return request("GET", "/v1/inboxes/" + enc(inboxId) + "/messages" + qs(query));
    }

    /** GET /v1/messages/{id} -- full message (marks read, like the reference SDKs). */
    public Map<String, Object> getMessage(String messageId) { return getMessage(messageId, true); }

    /** GET /v1/messages/{id}; pass {@code markRead=false} to peek without marking read. */
    public Map<String, Object> getMessage(String messageId, boolean markRead) {
        String q = markRead ? "" : "?mark_read=false";
        return request("GET", "/v1/messages/" + enc(messageId) + q);
    }

    /**
     * POST /v1/messages/send -- body carries {@code from_inbox_id} or
     * {@code from}, plus {@code to}, {@code subject}, {@code text}/{@code html}.
     */
    public Map<String, Object> send(Map<String, Object> body) { return send(body, null); }

    /** POST /v1/messages/send with an Idempotency-Key. */
    public Map<String, Object> send(Map<String, Object> body, String idempotencyKey) {
        return request("POST", "/v1/messages/send", body, idempotencyKey);
    }

    /** POST /v1/messages/{id}/reply -- threading is set server-side. */
    public Map<String, Object> reply(String messageId, Map<String, Object> body) {
        return reply(messageId, body, null);
    }

    /** POST /v1/messages/{id}/reply with an Idempotency-Key. */
    public Map<String, Object> reply(String messageId, Map<String, Object> body, String idempotencyKey) {
        return request("POST", "/v1/messages/" + enc(messageId) + "/reply", body, idempotencyKey);
    }

    // ------------------------------------------------------------------ wait

    /** Options for {@link #waitFor(WaitOptions)}. */
    public static final class WaitOptions {
        private final String inboxId;
        private final String forTarget;
        private final long timeoutSeconds;
        private final String since;
        private final String fromContains;
        private final String subjectContains;

        private WaitOptions(Builder b) {
            this.inboxId = b.inboxId;
            this.forTarget = b.forTarget;
            this.timeoutSeconds = b.timeoutSeconds;
            this.since = b.since;
            this.fromContains = b.fromContains;
            this.subjectContains = b.subjectContains;
        }

        public static Builder builder(String inboxId) { return new Builder(inboxId); }

        public static final class Builder {
            private final String inboxId;
            private String forTarget = "message";
            private long timeoutSeconds = 60;
            private String since;
            private String fromContains;
            private String subjectContains;

            private Builder(String inboxId) { this.inboxId = inboxId; }

            /** "code", "link" or "message" (wire name {@code for}). */
            public Builder forTarget(String forTarget) { this.forTarget = forTarget; return this; }
            /** TOTAL timeout in seconds across all server holds (default 60). */
            public Builder timeoutSeconds(long timeoutSeconds) { this.timeoutSeconds = timeoutSeconds; return this; }
            /** Resume cursor from a previous timeout result. */
            public Builder since(String since) { this.since = since; return this; }
            public Builder fromContains(String fromContains) { this.fromContains = fromContains; return this; }
            public Builder subjectContains(String subjectContains) { this.subjectContains = subjectContains; return this; }
            public WaitOptions build() { return new WaitOptions(this); }
        }
    }

    /**
     * GET /v1/inboxes/{id}/wait -- block for a matching inbound message.
     * The server holds each request at most 120 s, so this loops with
     * {@code hold = min(120, remaining)}, advancing via the returned cursor,
     * until matched or the TOTAL {@code timeoutSeconds} elapses. A timeout is
     * a RESULT ({@code WaitResult.timedOut()}), never an exception.
     */
    public WaitResult waitFor(WaitOptions o) {
        if (o == null || o.inboxId == null || o.inboxId.isBlank()) {
            throw new ArrivaMailException(0, "validation_failed",
                    "waitFor: inboxId is required.",
                    "Pass the id returned by createInbox().", null, null);
        }
        long timeout = Math.max(1, o.timeoutSeconds);
        long deadline = System.nanoTime() + Duration.ofSeconds(timeout).toNanos();
        String cursor = o.since != null ? o.since : marks.get(o.inboxId);
        Map<String, Object> last = null;
        for (;;) {
            long remainingMs = Math.max(0, Duration.ofNanos(deadline - System.nanoTime()).toMillis());
            long remainingS = Math.max(1, (remainingMs + 999) / 1000);
            long holdS = Math.min(120, remainingS);
            Map<String, Object> query = Json.obj(
                    "for", o.forTarget,
                    "timeout", holdS,
                    "since", cursor,
                    "from_contains", o.fromContains,
                    "subject_contains", o.subjectContains);
            Map<String, Object> result = request("GET",
                    "/v1/inboxes/" + enc(o.inboxId) + "/wait" + qs(query),
                    null, null, holdS + 30);
            if ("matched".equals(Json.str(result, "status"))) {
                Map<String, Object> msg = Json.map(result.get("message"));
                if (msg != null && marks.containsKey(o.inboxId)) mark(o.inboxId, Json.str(msg, "received_at"));
                return WaitResult.from(result, o.forTarget);
            }
            last = result;
            if (Json.str(result, "cursor") != null) cursor = Json.str(result, "cursor");
            if (System.nanoTime() >= deadline) {
                return last != null
                        ? WaitResult.from(last, o.forTarget)
                        : WaitResult.timeout(timeout * 1000, o.forTarget, cursor);
            }
            // If the server answered early, pause before asking again.
            try {
                Thread.sleep(1000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return WaitResult.from(last, o.forTarget);
            }
        }
    }

    /** Wait for any matching message (default total timeout 60 s). */
    public WaitResult waitForMessage(String inboxId) {
        return waitFor(WaitOptions.builder(inboxId).forTarget("message").build());
    }

    /** Wait for a message carrying a verification code (default total timeout 60 s). */
    public WaitResult waitForCode(String inboxId) {
        return waitFor(WaitOptions.builder(inboxId).forTarget("code").build());
    }

    /** Wait for a message carrying a link (default total timeout 60 s). */
    public WaitResult waitForLink(String inboxId) {
        return waitFor(WaitOptions.builder(inboxId).forTarget("link").build());
    }

    /** Full-control variants taking {@link WaitOptions} (the for-target is forced). */
    public WaitResult waitForMessage(WaitOptions o) { return waitFor(forceFor(o, "message")); }
    public WaitResult waitForCode(WaitOptions o) { return waitFor(forceFor(o, "code")); }
    public WaitResult waitForLink(WaitOptions o) { return waitFor(forceFor(o, "link")); }

    private static WaitOptions forceFor(WaitOptions o, String target) {
        WaitOptions.Builder b = WaitOptions.builder(o.inboxId)
                .forTarget(target)
                .timeoutSeconds(o.timeoutSeconds)
                .since(o.since)
                .fromContains(o.fromContains)
                .subjectContains(o.subjectContains);
        return b.build();
    }

    // --------------------------------------------------------------- sandbox

    /** POST /v1/sandbox/inboxes/{id}/simulate -- scenario "code" yields 042069 by default. Test keys only. */
    public Map<String, Object> simulate(String inboxId) { return simulate(inboxId, null, null); }

    /** POST /v1/sandbox/inboxes/{id}/simulate with options (e.g. scenario, code). */
    public Map<String, Object> simulate(String inboxId, Map<String, Object> body) {
        return simulate(inboxId, body, null);
    }

    /** POST /v1/sandbox/inboxes/{id}/simulate with options and an Idempotency-Key. */
    public Map<String, Object> simulate(String inboxId, Map<String, Object> body, String idempotencyKey) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("scenario", "code");
        if (body != null) b.putAll(body);
        return request("POST", "/v1/sandbox/inboxes/" + enc(inboxId) + "/simulate", b, idempotencyKey);
    }

    // ------------------------------------------------------------------ jobs

    /** POST /v1/jobs/verification */
    public Map<String, Object> verificationJob(Map<String, Object> body) {
        return verificationJob(body, null);
    }

    /** POST /v1/jobs/verification with an Idempotency-Key. */
    public Map<String, Object> verificationJob(Map<String, Object> body, String idempotencyKey) {
        return request("POST", "/v1/jobs/verification", body, idempotencyKey);
    }

    /** POST /v1/jobs/verification/{id}/check */
    public Map<String, Object> checkVerificationJob(String jobId) {
        return checkVerificationJob(jobId, null);
    }

    /** POST /v1/jobs/verification/{id}/check with a body. */
    public Map<String, Object> checkVerificationJob(String jobId, Map<String, Object> body) {
        return request("POST", "/v1/jobs/verification/" + enc(jobId) + "/check",
                body == null ? Map.of() : body);
    }

    /** GET /v1/jobs/{id} */
    public Map<String, Object> getJob(String jobId) {
        return request("GET", "/v1/jobs/" + enc(jobId));
    }

    /** GET /v1/jobs */
    public Map<String, Object> listJobs() { return request("GET", "/v1/jobs"); }

    // ------------------------------------------------------------ me / usage

    /** GET /v1/me */
    public Map<String, Object> me() { return request("GET", "/v1/me"); }

    /** GET /v1/me/usage -> { account_id, usage, counts, caps, events_recorded } */
    public Map<String, Object> usage() { return request("GET", "/v1/me/usage"); }

    /** GET /v1/usage */
    public Map<String, Object> usageSummary() { return request("GET", "/v1/usage"); }

    /** GET /v1/usage/jobs */
    public Map<String, Object> usageJobs() { return request("GET", "/v1/usage/jobs"); }

    // ------------------------------------- 2026-12-16 SDK refresh: provision /
    // claim / webhooks / migrate / compare. The provision, claim-token and
    // compare routes are public by design (the server ignores any
    // Authorization header on them); the claim-session methods must be
    // called on a client constructed with the SPONSOR SESSION token as
    // its API key.

    /** POST /v1/sandbox/provision -- step 0 of the golden path: NO credential,
     * NO human. Mints a fenced sandbox-live account + API key (inbox #1
     * pre-created; claim_url for the human sponsor in the response). */
    public Map<String, Object> provisionSandbox(Map<String, Object> body) {
        return request("POST", "/v1/sandbox/provision", body == null ? Map.of() : body);
    }

    /** Resume a verification job: "waiting" is nudged with one check;
     * "timeout" is re-run as a fresh job on the same inbox (timeouts are
     * never charged); completed/refused are terminal, returned as-is. */
    public Map<String, Object> resumeVerificationJob(String jobId, int timeoutS) {
        Map<String, Object> job = getJob(jobId);
        Object status = job.get("status");
        if ("waiting".equals(status)) return checkVerificationJob(jobId);
        if ("timeout".equals(status)) {
            Map<String, Object> body = new java.util.HashMap<>();
            body.put("inbox_id", job.get("inbox_id"));
            body.put("timeout_s", timeoutS > 0 ? timeoutS : 300);
            if (job.get("from_contains") != null) body.put("from_contains", job.get("from_contains"));
            if (job.get("subject_contains") != null) body.put("subject_contains", job.get("subject_contains"));
            return verificationJob(body);
        }
        return job;
    }

    /** POST /v1/account/claim (operator keys; a self-provisioned sandbox key
     * can never claim itself -- see claimStart/claimConfirm). */
    public Map<String, Object> claimAccount() {
        return request("POST", "/v1/account/claim", Map.of());
    }

    /** POST /v1/claim/{token}/start -- sponsor email -> emailed 6-digit code. */
    public Map<String, Object> claimStart(String token, String email, String accountName) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("email", email);
        if (accountName != null) body.put("account_name", accountName);
        return request("POST", "/v1/claim/" + enc(token) + "/start", body);
    }

    /** POST /v1/claim/{token}/confirm -- code -> claimed + sponsor session. */
    public Map<String, Object> claimConfirm(String token, String code) {
        return request("POST", "/v1/claim/" + enc(token) + "/confirm", Map.of("code", code));
    }

    /** POST /v1/claim/signin -- magic-link re-entry (enumeration-safe). */
    public Map<String, Object> claimSignin(String email) {
        return request("POST", "/v1/claim/signin", Map.of("email", email));
    }

    /** POST /v1/claim/signin/confirm -- code -> sponsor session. */
    public Map<String, Object> claimSigninConfirm(String email, String code) {
        return request("POST", "/v1/claim/signin/confirm", Map.of("email", email, "code", code));
    }

    /** GET /v1/claim/session -- call on a client whose API key IS the sponsor session token. */
    public Map<String, Object> claimSession() { return request("GET", "/v1/claim/session"); }

    /** GET /v1/claim/domains (session-keyed client, see claimSession). */
    public Map<String, Object> claimDomains() { return request("GET", "/v1/claim/domains"); }

    /** POST /v1/claim/domains (session-keyed client, see claimSession). */
    public Map<String, Object> claimAddDomain(String domain) {
        return request("POST", "/v1/claim/domains", Map.of("domain", domain));
    }

    /** POST /v1/claim/domains/{id}/verify (session-keyed client). */
    public Map<String, Object> claimVerifyDomain(String domainId) {
        return request("POST", "/v1/claim/domains/" + enc(domainId) + "/verify", Map.of());
    }

    /** POST /v1/webhooks -- the signing secret is returned exactly once. */
    public Map<String, Object> createWebhook(Map<String, Object> body, String idempotencyKey) {
        return request("POST", "/v1/webhooks", body == null ? Map.of() : body, idempotencyKey);
    }

    /** GET /v1/webhooks */
    public Map<String, Object> listWebhooks() { return request("GET", "/v1/webhooks"); }

    /** DELETE /v1/webhooks/{id} */
    public Map<String, Object> deleteWebhook(String id) {
        return request("DELETE", "/v1/webhooks/" + enc(id));
    }

    /** POST /v1/webhooks/{id}/rotate-secret (new secret returned once). */
    public Map<String, Object> rotateWebhookSecret(String id) {
        return request("POST", "/v1/webhooks/" + enc(id) + "/rotate-secret", Map.of());
    }

    /** POST /v1/webhooks/{id}/enable */
    public Map<String, Object> enableWebhook(String id) {
        return request("POST", "/v1/webhooks/" + enc(id) + "/enable", Map.of());
    }

    /** POST /v1/webhooks/{id}/replay */
    public Map<String, Object> replayWebhook(String id, Map<String, Object> body) {
        return request("POST", "/v1/webhooks/" + enc(id) + "/replay", body == null ? Map.of() : body);
    }

    /** POST /v1/webhooks/process -- drain pending deliveries now. */
    public Map<String, Object> processWebhooks() {
        return request("POST", "/v1/webhooks/process", Map.of());
    }

    /** GET /v1/webhooks/dead-letter -- exhausted deliveries (the DLQ). */
    public Map<String, Object> listDeadLetter() { return request("GET", "/v1/webhooks/dead-letter"); }

    /** POST /v1/webhooks/dead-letter/{id}/replay -- replay ONE delivery. */
    public Map<String, Object> replayDeadLetter(String deliveryId) {
        return request("POST", "/v1/webhooks/dead-letter/" + enc(deliveryId) + "/replay", Map.of());
    }

    /** POST /v1/migrations -- migration from an EXPORT payload (dry-run by default). */
    public Map<String, Object> migrate(Map<String, Object> body, String idempotencyKey) {
        return request("POST", "/v1/migrations", body == null ? Map.of() : body, idempotencyKey);
    }

    /** GET /v1/compare/cost -- pre-signup cost simulator (public). */
    public Map<String, Object> compareCost(int inboxes, int sendsPerMonth, int receivesPerMonth, int verificationJobsPerMonth) {
        return request("GET", "/v1/compare/cost?inboxes=" + inboxes
                + "&sends_per_month=" + sendsPerMonth
                + "&receives_per_month=" + receivesPerMonth
                + "&verification_jobs_per_month=" + verificationJobsPerMonth);
    }

    /** GET /v1/usage/sponsor-report -- the sponsor artefact. */
    public Map<String, Object> sponsorReport() { return request("GET", "/v1/usage/sponsor-report"); }

    // --------------------------------------------------------------- helpers

    /** Path-segment encoding (URLEncoder is form encoding; fix the space rule). */
    private static String enc(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8).replace("+", "%20");
    }

    /** Query string from a map; null values are skipped (like the Node SDK). */
    private static String qs(Map<String, Object> params) {
        if (params == null || params.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, Object> e : params.entrySet()) {
            if (e.getValue() == null) continue;
            sb.append(sb.length() == 0 ? '?' : '&');
            sb.append(URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8));
            sb.append('=');
            sb.append(URLEncoder.encode(String.valueOf(e.getValue()), StandardCharsets.UTF_8));
        }
        return sb.toString();
    }
}
