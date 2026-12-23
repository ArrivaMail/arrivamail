using System.Text.Json;

namespace ArrivaMail;

/// <summary>
/// Typed ArrivaMail API error, parsed from the server's
/// <c>{ "error": { "code", "message", "next_action", "request_id", "details"? } }</c> shape.
/// Network failures surface as <see cref="Code"/> = <c>"network_error"</c> with
/// <see cref="Status"/> = 0. Raw HTTP errors are never thrown.
/// </summary>
public sealed class ArrivaMailException : Exception
{
    public ArrivaMailException(
        string message,
        int status = 0,
        string code = "network_error",
        string? nextAction = null,
        string? requestId = null,
        JsonElement? details = null,
        Exception? innerException = null)
        : base(message, innerException)
    {
        Status = status;
        Code = code;
        NextAction = nextAction;
        RequestId = requestId;
        Details = details;
    }

    /// <summary>HTTP status code, or 0 for a network / client-side failure.</summary>
    public int Status { get; }

    /// <summary>Machine-readable error code, e.g. <c>missing_api_key</c>, <c>network_error</c>.</summary>
    public string Code { get; }

    /// <summary>What the caller should do next, as told by the server (may be null).</summary>
    public string? NextAction { get; }

    /// <summary>Server request id for support / log correlation (may be null).</summary>
    public string? RequestId { get; }

    /// <summary>Optional structured details from the server's error body.</summary>
    public JsonElement? Details { get; }

    internal static ArrivaMailException FromErrorBody(int status, JsonElement root, string method, string path)
    {
        string code = $"http_{status}";
        string message = $"ArrivaMail: HTTP {status} on {method} {path}";
        string? nextAction = null;
        string? requestId = null;
        JsonElement? details = null;

        if (root.ValueKind == JsonValueKind.Object &&
            root.TryGetProperty("error", out var error) &&
            error.ValueKind == JsonValueKind.Object)
        {
            if (error.TryGetProperty("code", out var c) && c.ValueKind == JsonValueKind.String)
                code = c.GetString() ?? code;
            if (error.TryGetProperty("message", out var m) && m.ValueKind == JsonValueKind.String)
                message = m.GetString() ?? message;
            if (error.TryGetProperty("next_action", out var n) && n.ValueKind == JsonValueKind.String)
                nextAction = n.GetString();
            if (error.TryGetProperty("request_id", out var r) && r.ValueKind == JsonValueKind.String)
                requestId = r.GetString();
            if (error.TryGetProperty("details", out var d))
                details = d.Clone();
        }

        return new ArrivaMailException(message, status, code, nextAction, requestId, details);
    }
}
