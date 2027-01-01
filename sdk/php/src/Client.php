<?php

declare(strict_types=1);

namespace ArrivaMail;

/**
 * ArrivaMail PHP client — thin, ext-curl only, no dependencies (PHP 8.1+).
 *
 *   $wm = new \ArrivaMail\Client();                 // reads ARRIVAMAIL_API_KEY
 *   $inbox = $wm->createInbox();                  // call 1
 *   // … use $inbox['address'] in a third-party signup …
 *   $result = $wm->waitForCode($inbox['id']);     // call 2 → $result['code']
 *
 * Every method mirrors one REST route (see app/openapi.json and
 * sdk/SDK_CONTRACT.md). Bodies and results are plain PHP arrays (decoded
 * JSON). API errors throw ArrivaMailException carrying the server's typed
 * error shape: { error: { code, message, next_action, request_id } }.
 *
 * Config (constructor wins, then environment, then default):
 *   apiKey  ← ARRIVAMAIL_API_KEY   (required for authenticated calls; a
 *                                 keyless client may still call the public
 *                                 provisionSandbox() / compareCost() routes —
 *                                 any other call without a key throws
 *                                 ArrivaMailException "missing_api_key")
 *   baseUrl ← ARRIVAMAIL_BASE_URL (default https://api.arrivamail.com;
 *                                 paths already include /v1; trailing "/"
 *                                 is stripped)
 */
class Client
{
    public const VERSION = '0.2.1';

    private ?string $apiKey;
    private string $baseUrl;

    /**
     * Per inbox created by this client: the instant after which mail is new.
     * Starts at creation and moves to each message a wait returns, so a code
     * that lands before the wait begins is never missed and a code already
     * returned is never returned twice.
     *
     * @var array<string, string>
     */
    private array $marks = [];

    /** Per-request curl timeout in seconds (the wait loop raises it past its hold). */
    private int $timeout;

    /**
     * @param array{apiKey?: ?string, api_key?: ?string, baseUrl?: ?string, base_url?: ?string, timeout?: ?int}|string|null $config
     *        Either an options array, a bare API-key string, or null
     *        (environment only).
     */
    public function __construct(array|string|null $config = null, ?string $baseUrl = null, ?int $timeout = null)
    {
        if (is_string($config)) {
            $config = ['apiKey' => $config];
        }
        $config ??= [];

        $apiKey = $config['apiKey'] ?? $config['api_key'] ?? null;
        $base = $baseUrl ?? $config['baseUrl'] ?? $config['base_url'] ?? null;
        $this->timeout = $timeout ?? $config['timeout'] ?? 140;

        if ($apiKey === null || $apiKey === '') {
            $env = getenv('ARRIVAMAIL_API_KEY');
            $apiKey = ($env === false || $env === '') ? null : $env;
        }
        // A keyless client is allowed so the PUBLIC routes work with no
        // credential at all — provisionSandbox() (POST /v1/sandbox/provision)
        // and compareCost() (GET /v1/compare/cost). Every other call made
        // without a key throws the typed missing_api_key error at request
        // time (see doRequest), so a keyless client can never silently
        // send an unauthenticated request.
        $this->apiKey = $apiKey;

        if ($base === null || $base === '') {
            $env = getenv('ARRIVAMAIL_BASE_URL');
            $base = ($env === false || $env === '') ? 'https://api.arrivamail.com' : $env;
        }
        $this->baseUrl = rtrim($base, '/');
        $parts = parse_url($this->baseUrl) ?: [];
        $scheme = strtolower($parts['scheme'] ?? '');
        $local = in_array($parts['host'] ?? '', ['localhost', '127.0.0.1', '[::1]'], true);
        if (!isset($parts['host']) || !($scheme === 'https' || ($scheme === 'http' && $local))) {
            throw new ArrivaMailException([
                'code' => 'insecure_base_url',
                'message' => 'ArrivaMail: baseUrl must use https (plain http is accepted only for localhost), so an API key is never sent unencrypted.',
                'nextAction' => 'Use https://api.arrivamail.com.',
            ]);
        }
    }

    // ------------------------------------------------------------------
    // Transport
    // ------------------------------------------------------------------

    /**
     * Generic escape hatch: any method + path in the registry.
     *
     * @param array<string, mixed>|null $body JSON body (null = no body)
     * @return array<string, mixed>|null Decoded JSON response
     */
    public function request(string $method, string $path, ?array $body = null, ?string $idempotencyKey = null): ?array
    {
        return $this->doRequest($method, $path, $body, $idempotencyKey, null);
    }

    /**
     * @param array<string, mixed>|null $body
     * @return array<string, mixed>|null
     */
    private function doRequest(string $method, string $path, ?array $body, ?string $idempotencyKey, ?int $timeoutSeconds): ?array
    {
        $method = strtoupper($method);
        $url = $this->baseUrl . $path;

        $headers = [];
        if ($this->apiKey !== null) {
            $headers[] = 'Authorization: Bearer ' . $this->apiKey;
        } elseif (!str_starts_with($path, '/v1/sandbox/provision') && !str_starts_with($path, '/v1/compare/cost')) {
            throw new ArrivaMailException([
                'code' => 'missing_api_key',
                'message' => 'ArrivaMail: apiKey is required (an ak_live_… / ak_test_… key, an inbox token, or the bootstrap secret).',
                'nextAction' => 'Pass apiKey to the constructor or set ARRIVAMAIL_API_KEY.',
            ]);
        }
        $payload = null;
        if ($body !== null) {
            // An empty PHP array must encode as a JSON object, not "[]".
            $payload = json_encode($body === [] ? new \stdClass() : $body);
            if ($payload === false) {
                throw new ArrivaMailException([
                    'code' => 'validation_failed',
                    'message' => 'ArrivaMail: request body is not JSON-encodable: ' . json_last_error_msg(),
                    'nextAction' => 'Pass plain arrays / scalars as the request body.',
                ]);
            }
            $headers[] = 'Content-Type: application/json';
        }
        if ($idempotencyKey !== null && $idempotencyKey !== '') {
            $headers[] = 'Idempotency-Key: ' . $idempotencyKey;
        }

        $ch = curl_init($url);
        if ($ch === false) {
            throw new ArrivaMailException([
                'code' => 'network_error',
                'message' => 'ArrivaMail: could not initialise curl for ' . $path,
                'nextAction' => 'Check baseUrl / network and retry.',
            ]);
        }
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 15,
            CURLOPT_USERAGENT => 'arrivamail-php/' . self::VERSION,
            CURLOPT_TIMEOUT => $timeoutSeconds ?? $this->timeout,
        ]);
        if ($payload !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        }

        $raw = curl_exec($ch);
        if ($raw === false) {
            $errno = curl_errno($ch);
            $error = curl_error($ch);
            curl_close($ch);
            throw new ArrivaMailException([
                'code' => 'network_error',
                'message' => 'ArrivaMail: request to ' . $path . ' failed: ' . $error . ' (curl ' . $errno . ')',
                'nextAction' => 'Check baseUrl / network and retry.',
            ]);
        }
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        $data = null;
        if (is_string($raw) && $raw !== '') {
            $decoded = json_decode($raw, true);
            $data = is_array($decoded) ? $decoded : null;
        }

        if ($status < 200 || $status >= 300) {
            throw ArrivaMailException::fromErrorBody($status, $data, $method, $path);
        }

        return $data;
    }

    /** Build "?a=1&b=2", skipping null values; booleans become "true"/"false". */
    private static function qs(array $params): string
    {
        $clean = [];
        foreach ($params as $key => $value) {
            if ($value === null) {
                continue;
            }
            $clean[$key] = is_bool($value) ? ($value ? 'true' : 'false') : (string) $value;
        }
        return $clean === [] ? '' : '?' . http_build_query($clean);
    }

    private static function enc(string $id): string
    {
        return rawurlencode($id);
    }

    /**
     * Pull an idempotency key out of an options array (keys
     * "idempotencyKey" / "idempotency_key") when no explicit one was given;
     * the key is removed from the array so it never leaks into a body.
     *
     * @param array<string, mixed> $opts
     */
    private static function takeIdempotencyKey(array &$opts, ?string $explicit): ?string
    {
        $fromOpts = $opts['idempotencyKey'] ?? $opts['idempotency_key'] ?? null;
        unset($opts['idempotencyKey'], $opts['idempotency_key']);
        return $explicit ?? (is_string($fromOpts) ? $fromOpts : null);
    }

    /** Rename camelCase option keys to the wire's snake_case, in place values. */
    private static function mapKeys(array $opts, array $map): array
    {
        foreach ($map as $camel => $snake) {
            if (array_key_exists($camel, $opts)) {
                $opts[$snake] = $opts[$camel];
                unset($opts[$camel]);
            }
        }
        return $opts;
    }

    // ------------------------------------------------------------------
    // Accounts & API keys
    // ------------------------------------------------------------------

    /** POST /v1/accounts */
    public function createAccount(array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        return $this->doRequest('POST', '/v1/accounts', $opts, $key, null);
    }

    /** POST /v1/api-keys */
    public function createApiKey(array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        return $this->doRequest('POST', '/v1/api-keys', $opts, $key, null);
    }

    /** GET /v1/api-keys */
    public function listApiKeys(): ?array
    {
        return $this->doRequest('GET', '/v1/api-keys', null, null, null);
    }

    /** DELETE /v1/api-keys/{id} */
    public function deleteApiKey(string $id): ?array
    {
        return $this->doRequest('DELETE', '/v1/api-keys/' . self::enc($id), null, null, null);
    }

    // ------------------------------------------------------------------
    // Inboxes
    // ------------------------------------------------------------------

    /** POST /v1/inboxes → { id, address, inbox_token, expires_at, … } — address is live immediately. */
    public function createInbox(array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        $inbox = $this->doRequest('POST', '/v1/inboxes', $opts, $key, null);
        $this->mark($inbox['id'] ?? null, $inbox['created_at'] ?? null);
        return $inbox;
    }

    private function mark(?string $inboxId, ?string $at): void
    {
        if ($inboxId === null || $at === null) {
            return;
        }
        if (count($this->marks) >= 10000) {
            $this->marks = [];
        }
        $this->marks[$inboxId] = $at;
    }

    /** GET /v1/inboxes → { data: [inbox…], next_cursor } */
    public function listInboxes(): ?array
    {
        return $this->doRequest('GET', '/v1/inboxes', null, null, null);
    }

    /** GET /v1/inboxes/{id} */
    public function getInbox(string $inboxId): ?array
    {
        return $this->doRequest('GET', '/v1/inboxes/' . self::enc($inboxId), null, null, null);
    }

    /** DELETE /v1/inboxes/{id} → { deleted: true } */
    public function deleteInbox(string $inboxId): ?array
    {
        return $this->doRequest('DELETE', '/v1/inboxes/' . self::enc($inboxId), null, null, null);
    }

    // ------------------------------------------------------------------
    // Messages
    // ------------------------------------------------------------------

    /**
     * GET /v1/inboxes/{id}/messages → { data: [summary…], next_cursor, total }
     * Options: direction, unread, label, fromContains, subjectContains, q,
     * limit, includeHeld (snake_case spellings pass through untouched).
     */
    public function listMessages(string $inboxId, array $opts = []): ?array
    {
        $opts = self::mapKeys($opts, [
            'fromContains' => 'from_contains',
            'subjectContains' => 'subject_contains',
            'includeHeld' => 'include_held',
        ]);
        $query = self::qs([
            'direction' => $opts['direction'] ?? null,
            'unread' => $opts['unread'] ?? null,
            'label' => $opts['label'] ?? null,
            'from_contains' => $opts['from_contains'] ?? null,
            'subject_contains' => $opts['subject_contains'] ?? null,
            'q' => $opts['q'] ?? null,
            'limit' => $opts['limit'] ?? null,
            'include_held' => $opts['include_held'] ?? null,
        ]);
        return $this->doRequest('GET', '/v1/inboxes/' . self::enc($inboxId) . '/messages' . $query, null, null, null);
    }

    /**
     * GET /v1/messages/{id} → full message (marks read unless
     * $opts['markRead'] === false).
     */
    public function getMessage(string $messageId, array $opts = []): ?array
    {
        $markRead = $opts['markRead'] ?? $opts['mark_read'] ?? null;
        $query = self::qs(['mark_read' => $markRead === false ? 'false' : null]);
        return $this->doRequest('GET', '/v1/messages/' . self::enc($messageId) . $query, null, null, null);
    }

    /**
     * POST /v1/messages/send — body carries from_inbox_id (option
     * fromInboxId) or from (option from), plus to, subject, text/html.
     * Extra keys (cc, bcc, tags, …) pass through verbatim.
     */
    public function send(array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        $opts = self::mapKeys($opts, ['fromInboxId' => 'from_inbox_id']);
        return $this->doRequest('POST', '/v1/messages/send', $opts, $key, null);
    }

    /** POST /v1/messages/{id}/reply — threading is set server-side. Option replyAll → reply_all. */
    public function reply(string $messageId, array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        if (!empty($opts['replyAll'])) {
            $opts['reply_all'] = true;
        }
        unset($opts['replyAll']);
        return $this->doRequest('POST', '/v1/messages/' . self::enc($messageId) . '/reply', $opts, $key, null);
    }

    // ------------------------------------------------------------------
    // Wait — the core loop
    // ------------------------------------------------------------------

    /**
     * GET /v1/inboxes/{id}/wait — block for a matching inbound message.
     *
     * Options: for ("message" | "code" | "link", default "message"),
     * timeout (TOTAL seconds, default 60), since (resume cursor),
     * fromContains, subjectContains.
     *
     * The server holds each request at most 120 s, so this loops:
     * hold = min(120, remaining), advancing with the returned cursor as
     * `since`, until matched or the deadline passes. A timeout is a
     * RESULT, never an exception:
     *   ['status' => 'timeout', 'waited_ms' => …, 'for' => …, 'cursor' => …]
     * — resumable via since: cursor. On a match:
     *   ['status' => 'matched', 'message' => …, 'code' => ?, 'links' => ?, …]
     *
     * @param array{for?: string, timeout?: int|float, since?: ?string, fromContains?: string, subjectContains?: string} $opts
     * @return array<string, mixed>
     */
    public function waitFor(string $inboxId, array $opts = []): array
    {
        if ($inboxId === '') {
            throw new ArrivaMailException([
                'code' => 'validation_failed',
                'message' => 'waitFor: inboxId is required.',
                'nextAction' => 'Pass the id returned by createInbox().',
            ]);
        }
        $want = (string) ($opts['for'] ?? 'message');
        $timeout = max(1, (int) ($opts['timeout'] ?? 60));
        $cursor = $opts['since'] ?? $this->marks[$inboxId] ?? null;
        $fromContains = $opts['fromContains'] ?? $opts['from_contains'] ?? null;
        $subjectContains = $opts['subjectContains'] ?? $opts['subject_contains'] ?? null;

        $deadline = microtime(true) + $timeout;
        $last = null;

        for (;;) {
            $remaining = max(1, (int) ceil($deadline - microtime(true)));
            $hold = min(120, $remaining);
            $query = self::qs([
                'for' => $want,
                'timeout' => $hold,
                'since' => $cursor,
                'from_contains' => $fromContains,
                'subject_contains' => $subjectContains,
            ]);
            // Give curl room past the server-side hold.
            $result = $this->doRequest(
                'GET',
                '/v1/inboxes/' . self::enc($inboxId) . '/wait' . $query,
                null,
                null,
                $hold + 30
            );
            if ($result !== null && ($result['status'] ?? null) === 'matched') {
                if (isset($this->marks[$inboxId])) {
                    $this->mark($inboxId, $result['message']['received_at'] ?? null);
                }
                return $result;
            }
            $last = $result;
            if ($result !== null && !empty($result['cursor'])) {
                $cursor = (string) $result['cursor'];
            }
            if (microtime(true) >= $deadline) {
                return $last ?? [
                    'status' => 'timeout',
                    'waited_ms' => $timeout * 1000,
                    'for' => $want,
                    'cursor' => $cursor,
                ];
            }
            // If the server answered early, pause before asking again.
            usleep(1_000_000);
        }
    }

    /** waitFor with for: "code" — the verification-code convenience. */
    public function waitForCode(string $inboxId, array $opts = []): array
    {
        $opts['for'] = 'code';
        return $this->waitFor($inboxId, $opts);
    }

    /** waitFor with for: "link". */
    public function waitForLink(string $inboxId, array $opts = []): array
    {
        $opts['for'] = 'link';
        return $this->waitFor($inboxId, $opts);
    }

    /** waitFor with for: "message". */
    public function waitForMessage(string $inboxId, array $opts = []): array
    {
        $opts['for'] = 'message';
        return $this->waitFor($inboxId, $opts);
    }

    // ------------------------------------------------------------------
    // Sandbox (test keys only)
    // ------------------------------------------------------------------

    /**
     * POST /v1/sandbox/inboxes/{id}/simulate — scenario "code" (the
     * default) yields the deterministic code 042069 unless overridden.
     *
     * @param array<string, mixed>|string $opts Options array, or a scenario string.
     */
    public function simulate(string $inboxId, array|string $opts = [], ?string $idempotencyKey = null): ?array
    {
        if (is_string($opts)) {
            $opts = ['scenario' => $opts];
        }
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        $body = array_merge(['scenario' => 'code'], $opts);
        return $this->doRequest('POST', '/v1/sandbox/inboxes/' . self::enc($inboxId) . '/simulate', $body, $key, null);
    }

    // ------------------------------------------------------------------
    // Verification jobs
    // ------------------------------------------------------------------

    /** POST /v1/jobs/verification */
    public function verificationJob(array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        return $this->doRequest('POST', '/v1/jobs/verification', $opts, $key, null);
    }

    /** POST /v1/jobs/verification/{id}/check */
    public function checkVerificationJob(string $jobId, array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        return $this->doRequest('POST', '/v1/jobs/verification/' . self::enc($jobId) . '/check', $opts, $key, null);
    }

    /** GET /v1/jobs/{id} */
    public function getJob(string $jobId): ?array
    {
        return $this->doRequest('GET', '/v1/jobs/' . self::enc($jobId), null, null, null);
    }

    /** GET /v1/jobs */
    public function listJobs(array $opts = []): ?array
    {
        return $this->doRequest('GET', '/v1/jobs' . self::qs($opts), null, null, null);
    }

    // ------------------------------------------------------------------
    // Account / usage
    // ------------------------------------------------------------------

    /** GET /v1/me */
    public function me(): ?array
    {
        return $this->doRequest('GET', '/v1/me', null, null, null);
    }

    /** GET /v1/me/usage → { account_id, usage, counts, caps, events_recorded } */
    public function usage(): ?array
    {
        return $this->doRequest('GET', '/v1/me/usage', null, null, null);
    }

    /** GET /v1/usage */
    public function usageSummary(array $opts = []): ?array
    {
        return $this->doRequest('GET', '/v1/usage' . self::qs($opts), null, null, null);
    }

    /** GET /v1/usage/jobs */
    public function usageJobs(array $opts = []): ?array
    {
        return $this->doRequest('GET', '/v1/usage/jobs' . self::qs($opts), null, null, null);
    }

    // ------------------------------------------------------------------
    // 2026-12-16 SDK refresh: provision / claim / webhooks / migrate /
    // compare. The provision, claim-token and compare routes are public
    // by design (the server ignores any Authorization header on them);
    // the claim-session methods must be called on a client constructed
    // with the SPONSOR SESSION token as its API key.
    // ------------------------------------------------------------------

    /** POST /v1/sandbox/provision — step 0 of the golden path: NO credential,
     * NO human. Mints a fenced sandbox-live account + API key (inbox #1
     * pre-created; claim_url for the human sponsor in the response). */
    public function provisionSandbox(array $opts = []): ?array
    {
        return $this->doRequest('POST', '/v1/sandbox/provision', $opts, null, null);
    }

    /** Resume a verification job: "waiting" is nudged with one check;
     * "timeout" is re-run as a fresh job on the same inbox (timeouts are
     * never charged); completed/refused are terminal, returned as-is. */
    public function resumeVerificationJob(string $jobId, int $timeoutS = 300): ?array
    {
        $job = $this->getJob($jobId);
        $status = $job['status'] ?? null;
        if ($status === 'waiting') {
            return $this->checkVerificationJob($jobId);
        }
        if ($status === 'timeout') {
            $body = ['inbox_id' => $job['inbox_id'] ?? null, 'timeout_s' => $timeoutS > 0 ? $timeoutS : 300];
            if (!empty($job['from_contains'])) {
                $body['from_contains'] = $job['from_contains'];
            }
            if (!empty($job['subject_contains'])) {
                $body['subject_contains'] = $job['subject_contains'];
            }
            return $this->verificationJob($body);
        }
        return $job;
    }

    /** POST /v1/account/claim (operator keys; a self-provisioned sandbox key
     * can never claim itself — see claimStart/claimConfirm). */
    public function claimAccount(): ?array
    {
        return $this->doRequest('POST', '/v1/account/claim', [], null, null);
    }

    /** POST /v1/claim/{token}/start — sponsor email → emailed 6-digit code. */
    public function claimStart(string $token, string $email, ?string $accountName = null): ?array
    {
        $body = ['email' => $email];
        if ($accountName !== null) {
            $body['account_name'] = $accountName;
        }
        return $this->doRequest('POST', '/v1/claim/' . self::enc($token) . '/start', $body, null, null);
    }

    /** POST /v1/claim/{token}/confirm — code → claimed + sponsor session. */
    public function claimConfirm(string $token, string $code): ?array
    {
        return $this->doRequest('POST', '/v1/claim/' . self::enc($token) . '/confirm', ['code' => $code], null, null);
    }

    /** POST /v1/claim/signin — magic-link re-entry (enumeration-safe). */
    public function claimSignin(string $email): ?array
    {
        return $this->doRequest('POST', '/v1/claim/signin', ['email' => $email], null, null);
    }

    /** POST /v1/claim/signin/confirm — code → sponsor session. */
    public function claimSigninConfirm(string $email, string $code): ?array
    {
        return $this->doRequest('POST', '/v1/claim/signin/confirm', ['email' => $email, 'code' => $code], null, null);
    }

    /** GET /v1/claim/session — call on a client whose API key IS the sponsor session token. */
    public function claimSession(): ?array
    {
        return $this->doRequest('GET', '/v1/claim/session', null, null, null);
    }

    /** GET /v1/claim/domains (session-keyed client, see claimSession). */
    public function claimDomains(): ?array
    {
        return $this->doRequest('GET', '/v1/claim/domains', null, null, null);
    }

    /** POST /v1/claim/domains (session-keyed client, see claimSession). */
    public function claimAddDomain(string $domain): ?array
    {
        return $this->doRequest('POST', '/v1/claim/domains', ['domain' => $domain], null, null);
    }

    /** POST /v1/claim/domains/{id}/verify (session-keyed client). */
    public function claimVerifyDomain(string $domainId): ?array
    {
        return $this->doRequest('POST', '/v1/claim/domains/' . self::enc($domainId) . '/verify', [], null, null);
    }

    /** POST /v1/webhooks — the signing secret is returned exactly once. */
    public function createWebhook(array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        return $this->doRequest('POST', '/v1/webhooks', $opts, $key, null);
    }

    /** GET /v1/webhooks */
    public function listWebhooks(): ?array
    {
        return $this->doRequest('GET', '/v1/webhooks', null, null, null);
    }

    /** DELETE /v1/webhooks/{id} */
    public function deleteWebhook(string $id): ?array
    {
        return $this->doRequest('DELETE', '/v1/webhooks/' . self::enc($id), null, null, null);
    }

    /** POST /v1/webhooks/{id}/rotate-secret (new secret returned once). */
    public function rotateWebhookSecret(string $id): ?array
    {
        return $this->doRequest('POST', '/v1/webhooks/' . self::enc($id) . '/rotate-secret', [], null, null);
    }

    /** POST /v1/webhooks/{id}/enable */
    public function enableWebhook(string $id): ?array
    {
        return $this->doRequest('POST', '/v1/webhooks/' . self::enc($id) . '/enable', [], null, null);
    }

    /** POST /v1/webhooks/{id}/replay */
    public function replayWebhook(string $id, array $opts = []): ?array
    {
        return $this->doRequest('POST', '/v1/webhooks/' . self::enc($id) . '/replay', $opts, null, null);
    }

    /** POST /v1/webhooks/process — drain pending deliveries now. */
    public function processWebhooks(): ?array
    {
        return $this->doRequest('POST', '/v1/webhooks/process', [], null, null);
    }

    /** GET /v1/webhooks/dead-letter — exhausted deliveries (the DLQ). */
    public function listDeadLetter(): ?array
    {
        return $this->doRequest('GET', '/v1/webhooks/dead-letter', null, null, null);
    }

    /** POST /v1/webhooks/dead-letter/{id}/replay — replay ONE delivery. */
    public function replayDeadLetter(string $deliveryId): ?array
    {
        return $this->doRequest('POST', '/v1/webhooks/dead-letter/' . self::enc($deliveryId) . '/replay', [], null, null);
    }

    /** POST /v1/migrations — migration from an EXPORT payload (dry-run by default). */
    public function migrate(array $opts = [], ?string $idempotencyKey = null): ?array
    {
        $key = self::takeIdempotencyKey($opts, $idempotencyKey);
        return $this->doRequest('POST', '/v1/migrations', $opts, $key, null);
    }

    /** GET /v1/compare/cost — pre-signup cost simulator (public). */
    public function compareCost(int $inboxes, int $sendsPerMonth, int $receivesPerMonth, int $verificationJobsPerMonth): ?array
    {
        return $this->doRequest('GET', '/v1/compare/cost' . self::qs([
            'inboxes' => $inboxes,
            'sends_per_month' => $sendsPerMonth,
            'receives_per_month' => $receivesPerMonth,
            'verification_jobs_per_month' => $verificationJobsPerMonth,
        ]), null, null, null);
    }

    /** GET /v1/usage/sponsor-report — the sponsor artefact. */
    public function sponsorReport(array $opts = []): ?array
    {
        return $this->doRequest('GET', '/v1/usage/sponsor-report' . self::qs($opts), null, null, null);
    }
}
