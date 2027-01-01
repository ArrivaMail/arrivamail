using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace ArrivaMail;

/// <summary>
/// Thin, async ArrivaMail client (HttpClient + System.Text.Json, no dependencies).
/// Every method mirrors one REST route from the SDK contract and returns the
/// response body as a <see cref="JsonElement"/>; API errors throw
/// <see cref="ArrivaMailException"/> carrying the server's typed error shape.
///
/// <code>
/// var wm = new ArrivaMailClient();                       // ARRIVAMAIL_API_KEY env
/// var inbox = await wm.CreateInboxAsync();             // call 1
/// // … use inbox.GetProperty("address") in a third-party signup …
/// var result = await wm.WaitForCodeAsync(inbox.GetProperty("id").GetString()!); // call 2
/// var code = result.GetProperty("code").GetString();
/// </code>
/// </summary>
public sealed class ArrivaMailClient : IDisposable
{
    private readonly HttpClient _http;
    private readonly bool _ownsHttp;
    private readonly string _apiKey;

    // Per inbox created by this client: the instant after which mail is new.
    // Starts at creation and moves to each message a wait returns, so a code
    // that lands before the wait begins is never missed and a code already
    // returned is never returned twice.
    private readonly System.Collections.Concurrent.ConcurrentDictionary<string, string> _marks = new();

    private void Mark(string? inboxId, JsonElement source, string field)
    {
        if (inboxId is null || source.ValueKind != JsonValueKind.Object
            || !source.TryGetProperty(field, out var at) || at.ValueKind != JsonValueKind.String) return;
        if (_marks.Count >= 10_000) _marks.Clear();
        _marks[inboxId] = at.GetString()!;
    }

    /// <summary>The resolved base URL (no trailing slash).</summary>
    public string BaseUrl { get; }

    public ArrivaMailClient(ArrivaMailOptions? options = null)
    {
        options ??= new ArrivaMailOptions();
        _apiKey = options.ApiKey ?? Environment.GetEnvironmentVariable("ARRIVAMAIL_API_KEY") ?? "";
        if (string.IsNullOrWhiteSpace(_apiKey))
        {
            throw new ArrivaMailException(
                "ArrivaMail: ApiKey is required (an ak_live_… / ak_test_… key, an inbox token, or the bootstrap secret).",
                code: "missing_api_key",
                nextAction: "Pass ApiKey in ArrivaMailOptions or set ARRIVAMAIL_API_KEY.");
        }

        var baseUrl = options.BaseUrl
            ?? Environment.GetEnvironmentVariable("ARRIVAMAIL_BASE_URL")
            ?? "https://api.arrivamail.com";
        BaseUrl = baseUrl.TrimEnd('/');
        if (!Uri.TryCreate(BaseUrl, UriKind.Absolute, out var parsed)
            || !(parsed.Scheme == Uri.UriSchemeHttps || (parsed.Scheme == Uri.UriSchemeHttp && parsed.IsLoopback)))
        {
            throw new ArrivaMailException(
                "ArrivaMail: BaseUrl must use https (plain http is accepted only for localhost), so an API key is never sent unencrypted.",
                code: "insecure_base_url",
                nextAction: "Use https://api.arrivamail.com.");
        }

        _ownsHttp = options.HttpClient is null;
        // The API never redirects; a 3xx is an error. The 140 s limit outlasts
        // the server's 120 s wait hold (HttpClient's own default is 100 s).
        _http = options.HttpClient ?? new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
        {
            Timeout = TimeSpan.FromSeconds(140),
        };
    }

    /// <summary>Convenience constructor: explicit key / base URL.</summary>
    public ArrivaMailClient(string apiKey, string? baseUrl = null, HttpClient? httpClient = null)
        : this(new ArrivaMailOptions { ApiKey = apiKey, BaseUrl = baseUrl, HttpClient = httpClient })
    {
    }

    public void Dispose()
    {
        if (_ownsHttp) _http.Dispose();
    }

    // ---- transport ---------------------------------------------------------

    /// <summary>
    /// Generic escape hatch: any method + path from the API registry.
    /// <paramref name="body"/> may be a <see cref="JsonNode"/>, a POCO / anonymous
    /// object, a dictionary, or a raw JSON string; it is sent as the JSON body.
    /// </summary>
    public async Task<JsonElement> RequestAsync(
        HttpMethod method, string path, object? body = null,
        string? idempotencyKey = null, CancellationToken cancellationToken = default)
    {
        using var request = new HttpRequestMessage(method, BaseUrl + path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _apiKey);
        request.Headers.TryAddWithoutValidation("User-Agent", "arrivamail-dotnet/0.2.1");
        if (!string.IsNullOrEmpty(idempotencyKey))
            request.Headers.TryAddWithoutValidation("Idempotency-Key", idempotencyKey);
        if (body is not null)
        {
            request.Content = new StringContent(SerializeBody(body), Encoding.UTF8, "application/json");
        }

        HttpResponseMessage response;
        try
        {
            response = await _http.SendAsync(request, cancellationToken).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw; // caller cancellation is not a ArrivaMail error
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or InvalidOperationException)
        {
            throw new ArrivaMailException(
                $"ArrivaMail: request to {path} failed: {ex.Message}",
                code: "network_error",
                nextAction: "Check BaseUrl / network and retry.",
                innerException: ex);
        }

        using (response)
        {
            var text = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
            JsonElement root = ParseJson(text);
            if (!response.IsSuccessStatusCode)
                throw ArrivaMailException.FromErrorBody((int)response.StatusCode, root, method.Method, path);
            return root;
        }
    }

    /// <summary>String-method overload of the escape hatch, e.g. <c>RequestAsync("GET", "/v1/capabilities")</c>.</summary>
    public Task<JsonElement> RequestAsync(
        string method, string path, object? body = null,
        string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(new HttpMethod(method), path, body, idempotencyKey, cancellationToken);

    private static string SerializeBody(object body) => body switch
    {
        string s => s,
        JsonNode node => node.ToJsonString(),
        JsonElement el => el.GetRawText(),
        _ => JsonSerializer.Serialize(body),
    };

    private static JsonElement ParseJson(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return JsonDocument.Parse("null").RootElement.Clone();
        try { return JsonDocument.Parse(text).RootElement.Clone(); }
        catch (JsonException) { return JsonDocument.Parse("null").RootElement.Clone(); }
    }

    private static string Esc(string value) => Uri.EscapeDataString(value);

    private static string Qs(params (string Key, object? Value)[] pairs)
    {
        var parts = new List<string>();
        foreach (var (key, value) in pairs)
        {
            if (value is null) continue;
            var text = value switch
            {
                bool b => b ? "true" : "false",
                _ => Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture) ?? "",
            };
            parts.Add($"{Uri.EscapeDataString(key)}={Uri.EscapeDataString(text)}");
        }
        return parts.Count == 0 ? "" : "?" + string.Join("&", parts);
    }

    private static JsonObject ToJsonObject(object? body)
    {
        if (body is null) return new JsonObject();
        var node = body switch
        {
            JsonNode n => n.DeepClone(),
            JsonElement el => JsonNode.Parse(el.GetRawText()),
            string s => JsonNode.Parse(s),
            _ => JsonSerializer.SerializeToNode(body),
        };
        return node as JsonObject
            ?? throw new ArrivaMailException("ArrivaMail: body must be a JSON object.", code: "validation_failed",
                    nextAction: "Pass a JsonObject, dictionary, or POCO with named properties.");
    }

    // ---- accounts ----------------------------------------------------------

    /// <summary>POST /v1/accounts</summary>
    public Task<JsonElement> CreateAccountAsync(object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/accounts", body ?? new JsonObject(), idempotencyKey, cancellationToken);

    // ---- api keys ------------------------------------------------------------

    /// <summary>POST /v1/api-keys</summary>
    public Task<JsonElement> CreateApiKeyAsync(object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/api-keys", body ?? new JsonObject(), idempotencyKey, cancellationToken);

    /// <summary>GET /v1/api-keys</summary>
    public Task<JsonElement> ListApiKeysAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/api-keys", null, null, cancellationToken);

    /// <summary>DELETE /v1/api-keys/{id}</summary>
    public Task<JsonElement> DeleteApiKeyAsync(string id, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Delete, $"/v1/api-keys/{Esc(id)}", null, null, cancellationToken);

    // ---- inboxes ---------------------------------------------------------------

    /// <summary>POST /v1/inboxes → { id, address, inbox_token, expires_at, … }. The address is live immediately.</summary>
    public async Task<JsonElement> CreateInboxAsync(object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
    {
        var inbox = await RequestAsync(HttpMethod.Post, "/v1/inboxes", body ?? new JsonObject(), idempotencyKey, cancellationToken).ConfigureAwait(false);
        if (inbox.ValueKind == JsonValueKind.Object && inbox.TryGetProperty("id", out var id)) Mark(id.GetString(), inbox, "created_at");
        return inbox;
    }

    /// <summary>GET /v1/inboxes → { data: [inbox…], next_cursor }</summary>
    public Task<JsonElement> ListInboxesAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/inboxes", null, null, cancellationToken);

    /// <summary>GET /v1/inboxes/{id}</summary>
    public Task<JsonElement> GetInboxAsync(string inboxId, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, $"/v1/inboxes/{Esc(inboxId)}", null, null, cancellationToken);

    /// <summary>DELETE /v1/inboxes/{id} → { deleted: true }</summary>
    public Task<JsonElement> DeleteInboxAsync(string inboxId, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Delete, $"/v1/inboxes/{Esc(inboxId)}", null, null, cancellationToken);

    // ---- messages -----------------------------------------------------------------

    /// <summary>GET /v1/inboxes/{id}/messages → { data: [summary…], next_cursor, total }</summary>
    public Task<JsonElement> ListMessagesAsync(string inboxId, ListMessagesOptions? options = null, CancellationToken cancellationToken = default)
    {
        options ??= new ListMessagesOptions();
        var path = $"/v1/inboxes/{Esc(inboxId)}/messages" + Qs(
            ("direction", options.Direction),
            ("unread", options.Unread),
            ("label", options.Label),
            ("from_contains", options.FromContains),
            ("subject_contains", options.SubjectContains),
            ("q", options.Q),
            ("limit", options.Limit),
            ("include_held", options.IncludeHeld));
        return RequestAsync(HttpMethod.Get, path, null, null, cancellationToken);
    }

    /// <summary>GET /v1/messages/{id} → full message (marks read unless <paramref name="markRead"/> is false).</summary>
    public Task<JsonElement> GetMessageAsync(string messageId, bool? markRead = null, CancellationToken cancellationToken = default)
    {
        var path = $"/v1/messages/{Esc(messageId)}" + Qs(("mark_read", markRead == false ? "false" : null));
        return RequestAsync(HttpMethod.Get, path, null, null, cancellationToken);
    }

    /// <summary>POST /v1/messages/send — body: <c>from_inbox_id</c> or <c>from</c>, <c>to</c>, <c>subject</c>, <c>text</c>/<c>html</c>.</summary>
    public Task<JsonElement> SendAsync(object body, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/messages/send", body, idempotencyKey, cancellationToken);

    /// <summary>Typed overload of <see cref="SendAsync(object, string?, CancellationToken)"/>.</summary>
    public Task<JsonElement> SendAsync(SendRequest send, string? idempotencyKey = null, CancellationToken cancellationToken = default)
    {
        var body = new JsonObject();
        if (send.Extra is not null)
            foreach (var (k, v) in send.Extra)
                body[k] = v is null ? null : JsonSerializer.SerializeToNode(v);
        if (send.FromInboxId is not null) body["from_inbox_id"] = send.FromInboxId;
        if (send.From is not null) body["from"] = send.From;
        if (send.To is not null) body["to"] = JsonSerializer.SerializeToNode(send.To);
        if (send.Subject is not null) body["subject"] = send.Subject;
        if (send.Text is not null) body["text"] = send.Text;
        if (send.Html is not null) body["html"] = send.Html;
        return SendAsync(body, idempotencyKey, cancellationToken);
    }

    /// <summary>POST /v1/messages/{id}/reply — threading is set server-side.</summary>
    public Task<JsonElement> ReplyAsync(string messageId, object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/messages/{Esc(messageId)}/reply", body ?? new JsonObject(), idempotencyKey, cancellationToken);

    /// <summary>Typed overload of <see cref="ReplyAsync(string, object?, string?, CancellationToken)"/>.</summary>
    public Task<JsonElement> ReplyAsync(string messageId, string? text = null, string? html = null, bool replyAll = false, string? idempotencyKey = null, CancellationToken cancellationToken = default)
    {
        var body = new JsonObject();
        if (text is not null) body["text"] = text;
        if (html is not null) body["html"] = html;
        if (replyAll) body["reply_all"] = true;
        return ReplyAsync(messageId, body, idempotencyKey, cancellationToken);
    }

    // ---- wait -----------------------------------------------------------------------

    /// <summary>
    /// GET /v1/inboxes/{id}/wait — block for a matching inbound message.
    /// The server holds each request at most 120s, so this loops with
    /// hold = min(120, remaining), advancing via the returned <c>cursor</c> as
    /// <c>since</c>, until matched or the total timeout elapses. A timeout is a
    /// RESULT, never an error: { status: "timeout", waited_ms, for, cursor } —
    /// resumable via <see cref="WaitForOptions.Since"/>.
    /// On a match: { status: "matched", message, code?, links?, … }.
    /// </summary>
    public async Task<JsonElement> WaitForAsync(string inboxId, WaitForOptions? options = null, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(inboxId))
        {
            throw new ArrivaMailException("WaitForAsync: inboxId is required.", code: "validation_failed",
                nextAction: "Pass the id returned by CreateInboxAsync().");
        }
        options ??= new WaitForOptions();
        var want = string.IsNullOrWhiteSpace(options.For) ? "message" : options.For;
        var totalSeconds = Math.Max(1, options.TimeoutSeconds);
        var deadline = DateTimeOffset.UtcNow.AddSeconds(totalSeconds);
        string? cursor = options.Since ?? (_marks.TryGetValue(inboxId, out var mark) ? mark : null);
        JsonElement? last = null;

        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var remainingS = Math.Max(1, (int)Math.Ceiling((deadline - DateTimeOffset.UtcNow).TotalSeconds));
            var holdS = Math.Min(120, remainingS);
            var path = $"/v1/inboxes/{Esc(inboxId)}/wait" + Qs(
                ("for", want),
                ("timeout", holdS),
                ("since", cursor),
                ("from_contains", options.FromContains),
                ("subject_contains", options.SubjectContains));

            var result = await RequestAsync(HttpMethod.Get, path, null, null, cancellationToken).ConfigureAwait(false);
            if (result.ValueKind == JsonValueKind.Object &&
                result.TryGetProperty("status", out var status) &&
                status.ValueKind == JsonValueKind.String && status.GetString() == "matched")
            {
                if (_marks.ContainsKey(inboxId) && result.TryGetProperty("message", out var msg)) Mark(inboxId, msg, "received_at");
                return result;
            }
            last = result;
            if (result.ValueKind == JsonValueKind.Object &&
                result.TryGetProperty("cursor", out var c) && c.ValueKind == JsonValueKind.String)
            {
                cursor = c.GetString();
            }
            if (DateTimeOffset.UtcNow >= deadline)
            {
                return last ?? ParseJson($$"""{"status":"timeout","waited_ms":{{totalSeconds * 1000}},"for":"{{want}}","cursor":{{(cursor is null ? "null" : JsonSerializer.Serialize(cursor))}}}""");
            }
            // If the server answered early, pause before asking again.
            await Task.Delay(1000, cancellationToken).ConfigureAwait(false);
        }
    }

    /// <summary>Wait specifically for an extracted verification code (<c>for=code</c>).</summary>
    public Task<JsonElement> WaitForCodeAsync(string inboxId, WaitForOptions? options = null, CancellationToken cancellationToken = default)
        => WaitForAsync(inboxId, WithFor(options, "code"), cancellationToken);

    /// <summary>Wait specifically for an extracted link (<c>for=link</c>).</summary>
    public Task<JsonElement> WaitForLinkAsync(string inboxId, WaitForOptions? options = null, CancellationToken cancellationToken = default)
        => WaitForAsync(inboxId, WithFor(options, "link"), cancellationToken);

    /// <summary>Wait for any matching message (<c>for=message</c>).</summary>
    public Task<JsonElement> WaitForMessageAsync(string inboxId, WaitForOptions? options = null, CancellationToken cancellationToken = default)
        => WaitForAsync(inboxId, WithFor(options, "message"), cancellationToken);

    private static WaitForOptions WithFor(WaitForOptions? options, string want)
    {
        options ??= new WaitForOptions();
        options.For = want;
        return options;
    }

    // ---- sandbox (test keys only) -------------------------------------------------------

    /// <summary>POST /v1/sandbox/inboxes/{id}/simulate — scenario "code" yields the deterministic code 042069 by default.</summary>
    public Task<JsonElement> SimulateAsync(string inboxId, object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
    {
        var obj = ToJsonObject(body);
        if (!obj.ContainsKey("scenario")) obj["scenario"] = "code";
        return RequestAsync(HttpMethod.Post, $"/v1/sandbox/inboxes/{Esc(inboxId)}/simulate", obj, idempotencyKey, cancellationToken);
    }

    // ---- verification jobs ------------------------------------------------------------------

    /// <summary>POST /v1/jobs/verification</summary>
    public Task<JsonElement> VerificationJobAsync(object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/jobs/verification", body ?? new JsonObject(), idempotencyKey, cancellationToken);

    /// <summary>Alias for <see cref="VerificationJobAsync"/>.</summary>
    public Task<JsonElement> CreateVerificationJobAsync(object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => VerificationJobAsync(body, idempotencyKey, cancellationToken);

    /// <summary>POST /v1/jobs/verification/{id}/check</summary>
    public Task<JsonElement> CheckVerificationJobAsync(string jobId, object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/jobs/verification/{Esc(jobId)}/check", body ?? new JsonObject(), idempotencyKey, cancellationToken);

    /// <summary>GET /v1/jobs/{id}</summary>
    public Task<JsonElement> GetJobAsync(string jobId, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, $"/v1/jobs/{Esc(jobId)}", null, null, cancellationToken);

    /// <summary>GET /v1/jobs</summary>
    public Task<JsonElement> ListJobsAsync(string? query = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/jobs" + (string.IsNullOrEmpty(query) ? "" : (query.StartsWith('?') ? query : "?" + query)), null, null, cancellationToken);

    // ---- account / usage -----------------------------------------------------------------------

    /// <summary>GET /v1/me</summary>
    public Task<JsonElement> MeAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/me", null, null, cancellationToken);

    /// <summary>GET /v1/me/usage → { account_id, usage, counts, caps, events_recorded }</summary>
    public Task<JsonElement> UsageAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/me/usage", null, null, cancellationToken);

    /// <summary>GET /v1/usage</summary>
    public Task<JsonElement> UsageSummaryAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/usage", null, null, cancellationToken);

    /// <summary>GET /v1/usage/jobs</summary>
    public Task<JsonElement> UsageJobsAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/usage/jobs", null, null, cancellationToken);

    // ---- 2026-12-16 SDK refresh: provision / claim / webhooks / migrate / compare --
    // The provision, claim-token and compare routes are public by design
    // (the server ignores any Authorization header on them); the
    // claim-session methods must be called on a client constructed with
    // the SPONSOR SESSION token as its API key.

    /// <summary>POST /v1/sandbox/provision — step 0 of the golden path: NO credential,
    /// NO human. Mints a fenced sandbox-live account + API key (inbox #1 pre-created;
    /// claim_url for the human sponsor in the response).</summary>
    public Task<JsonElement> ProvisionSandboxAsync(object? body = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/sandbox/provision", body ?? new JsonObject(), null, cancellationToken);

    /// <summary>Resume a verification job: "waiting" is nudged with one check;
    /// "timeout" is re-run as a fresh job on the same inbox (timeouts are never
    /// charged); completed/refused jobs are terminal and returned as-is.</summary>
    public async Task<JsonElement> ResumeVerificationJobAsync(string jobId, int timeoutS = 300, CancellationToken cancellationToken = default)
    {
        var job = await GetJobAsync(jobId, cancellationToken);
        var status = job.TryGetProperty("status", out var s) ? s.GetString() : null;
        if (status == "waiting") return await CheckVerificationJobAsync(jobId, null, null, cancellationToken);
        if (status == "timeout")
        {
            var body = new JsonObject { ["inbox_id"] = job.GetProperty("inbox_id").GetString(), ["timeout_s"] = timeoutS };
            if (job.TryGetProperty("from_contains", out var fc) && fc.ValueKind != JsonValueKind.Null) body["from_contains"] = fc.GetString();
            if (job.TryGetProperty("subject_contains", out var sc) && sc.ValueKind != JsonValueKind.Null) body["subject_contains"] = sc.GetString();
            return await VerificationJobAsync(body, null, cancellationToken);
        }
        return job;
    }

    /// <summary>POST /v1/account/claim (operator keys; a self-provisioned sandbox
    /// key can never claim itself — see ClaimStartAsync/ClaimConfirmAsync).</summary>
    public Task<JsonElement> ClaimAccountAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/account/claim", new JsonObject(), null, cancellationToken);

    /// <summary>POST /v1/claim/{token}/start — sponsor email → emailed 6-digit code.</summary>
    public Task<JsonElement> ClaimStartAsync(string token, string email, string? accountName = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/claim/{Esc(token)}/start",
            accountName == null ? new JsonObject { ["email"] = email } : new JsonObject { ["email"] = email, ["account_name"] = accountName },
            null, cancellationToken);

    /// <summary>POST /v1/claim/{token}/confirm — code → claimed + sponsor session.</summary>
    public Task<JsonElement> ClaimConfirmAsync(string token, string code, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/claim/{Esc(token)}/confirm", new JsonObject { ["code"] = code }, null, cancellationToken);

    /// <summary>POST /v1/claim/signin — magic-link re-entry (enumeration-safe).</summary>
    public Task<JsonElement> ClaimSigninAsync(string email, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/claim/signin", new JsonObject { ["email"] = email }, null, cancellationToken);

    /// <summary>POST /v1/claim/signin/confirm — code → sponsor session.</summary>
    public Task<JsonElement> ClaimSigninConfirmAsync(string email, string code, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/claim/signin/confirm", new JsonObject { ["email"] = email, ["code"] = code }, null, cancellationToken);

    /// <summary>GET /v1/claim/session — call on a client whose API key IS the sponsor session token.</summary>
    public Task<JsonElement> ClaimSessionAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/claim/session", null, null, cancellationToken);

    /// <summary>GET /v1/claim/domains (session-keyed client, see ClaimSessionAsync).</summary>
    public Task<JsonElement> ClaimDomainsAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/claim/domains", null, null, cancellationToken);

    /// <summary>POST /v1/claim/domains (session-keyed client, see ClaimSessionAsync).</summary>
    public Task<JsonElement> ClaimAddDomainAsync(string domain, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/claim/domains", new JsonObject { ["domain"] = domain }, null, cancellationToken);

    /// <summary>POST /v1/claim/domains/{id}/verify (session-keyed client).</summary>
    public Task<JsonElement> ClaimVerifyDomainAsync(string domainId, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/claim/domains/{Esc(domainId)}/verify", new JsonObject(), null, cancellationToken);

    /// <summary>POST /v1/webhooks — the signing secret is returned exactly once.</summary>
    public Task<JsonElement> CreateWebhookAsync(object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/webhooks", body ?? new JsonObject(), idempotencyKey, cancellationToken);

    /// <summary>GET /v1/webhooks</summary>
    public Task<JsonElement> ListWebhooksAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/webhooks", null, null, cancellationToken);

    /// <summary>DELETE /v1/webhooks/{id}</summary>
    public Task<JsonElement> DeleteWebhookAsync(string id, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Delete, $"/v1/webhooks/{Esc(id)}", null, null, cancellationToken);

    /// <summary>POST /v1/webhooks/{id}/rotate-secret (new secret returned once).</summary>
    public Task<JsonElement> RotateWebhookSecretAsync(string id, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/webhooks/{Esc(id)}/rotate-secret", new JsonObject(), null, cancellationToken);

    /// <summary>POST /v1/webhooks/{id}/enable</summary>
    public Task<JsonElement> EnableWebhookAsync(string id, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/webhooks/{Esc(id)}/enable", new JsonObject(), null, cancellationToken);

    /// <summary>POST /v1/webhooks/{id}/replay</summary>
    public Task<JsonElement> ReplayWebhookAsync(string id, object? body = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/webhooks/{Esc(id)}/replay", body ?? new JsonObject(), null, cancellationToken);

    /// <summary>POST /v1/webhooks/process — drain pending deliveries now.</summary>
    public Task<JsonElement> ProcessWebhooksAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/webhooks/process", new JsonObject(), null, cancellationToken);

    /// <summary>GET /v1/webhooks/dead-letter — exhausted deliveries (the DLQ).</summary>
    public Task<JsonElement> ListDeadLetterAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/webhooks/dead-letter", null, null, cancellationToken);

    /// <summary>POST /v1/webhooks/dead-letter/{id}/replay — replay ONE delivery.</summary>
    public Task<JsonElement> ReplayDeadLetterAsync(string deliveryId, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, $"/v1/webhooks/dead-letter/{Esc(deliveryId)}/replay", new JsonObject(), null, cancellationToken);

    /// <summary>POST /v1/migrations — migration from an EXPORT payload (dry-run by default).</summary>
    public Task<JsonElement> MigrateAsync(object? body = null, string? idempotencyKey = null, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Post, "/v1/migrations", body ?? new JsonObject(), idempotencyKey, cancellationToken);

    /// <summary>GET /v1/compare/cost — pre-signup cost simulator (public).</summary>
    public Task<JsonElement> CompareCostAsync(int inboxes, int sendsPerMonth, int receivesPerMonth, int verificationJobsPerMonth, CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, $"/v1/compare/cost?inboxes={inboxes}&sends_per_month={sendsPerMonth}&receives_per_month={receivesPerMonth}&verification_jobs_per_month={verificationJobsPerMonth}", null, null, cancellationToken);

    /// <summary>GET /v1/usage/sponsor-report — the sponsor artefact.</summary>
    public Task<JsonElement> SponsorReportAsync(CancellationToken cancellationToken = default)
        => RequestAsync(HttpMethod.Get, "/v1/usage/sponsor-report", null, null, cancellationToken);
}
