namespace ArrivaMail;

/// <summary>Configuration for <see cref="ArrivaMailClient"/>.</summary>
public sealed class ArrivaMailOptions
{
    /// <summary>
    /// API key (<c>ak_live_…</c> / <c>ak_test_…</c>, an inbox token, or the bootstrap secret).
    /// Falls back to the <c>ARRIVAMAIL_API_KEY</c> environment variable when null.
    /// </summary>
    public string? ApiKey { get; set; }

    /// <summary>
    /// API host root (paths already include <c>/v1</c>).
    /// Falls back to <c>ARRIVAMAIL_BASE_URL</c>, then <c>https://api.arrivamail.com</c>.
    /// A trailing <c>/</c> is stripped.
    /// </summary>
    public string? BaseUrl { get; set; }

    /// <summary>
    /// Optional caller-owned <see cref="HttpClient"/>. When supplied the client
    /// does not dispose it. When null, the client creates (and owns) one.
    /// </summary>
    public HttpClient? HttpClient { get; set; }
}

/// <summary>Options for <see cref="ArrivaMailClient.ListMessagesAsync"/>.</summary>
public sealed class ListMessagesOptions
{
    public string? Direction { get; set; }
    public bool? Unread { get; set; }
    public string? Label { get; set; }
    public string? FromContains { get; set; }
    public string? SubjectContains { get; set; }
    public string? Q { get; set; }
    public int? Limit { get; set; }
    public bool? IncludeHeld { get; set; }
}

/// <summary>
/// Options for the wait loop. <see cref="TimeoutSeconds"/> is a <b>total</b>
/// timeout (default 60s): the client re-holds in ≤120s slices, advancing via
/// the returned cursor, until a match or the deadline. A timeout is a result
/// (<c>{ status: "timeout", waited_ms, for, cursor }</c>), never an exception.
/// </summary>
public sealed class WaitForOptions
{
    /// <summary>What to wait for: <c>"code"</c>, <c>"link"</c> or <c>"message"</c> (default).</summary>
    public string For { get; set; } = "message";

    /// <summary>Total timeout in seconds (default 60).</summary>
    public int TimeoutSeconds { get; set; } = 60;

    public string? FromContains { get; set; }
    public string? SubjectContains { get; set; }

    /// <summary>Resume cursor from a previous timeout result.</summary>
    public string? Since { get; set; }
}

/// <summary>Body for <see cref="ArrivaMailClient.SendAsync(SendRequest, string?, CancellationToken)"/>.</summary>
public sealed class SendRequest
{
    /// <summary>Send from this inbox id (sent as <c>from_inbox_id</c>). Or set <see cref="From"/>.</summary>
    public string? FromInboxId { get; set; }

    /// <summary>Send from this address (sent as <c>from</c>). Or set <see cref="FromInboxId"/>.</summary>
    public string? From { get; set; }

    /// <summary>Recipient: a single address string, or a JSON array of addresses (JsonNode / string[]).</summary>
    public object? To { get; set; }

    public string? Subject { get; set; }
    public string? Text { get; set; }
    public string? Html { get; set; }

    /// <summary>Extra body fields (cc, bcc, tags, labels, send_at, …) passed through verbatim.</summary>
    public IDictionary<string, object?>? Extra { get; set; }
}
