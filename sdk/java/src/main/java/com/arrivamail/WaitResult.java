package com.arrivamail;

import java.util.List;
import java.util.Map;

/**
 * Result of a {@code waitFor} call. A timeout is a <b>result</b>, never an
 * error: when {@link #status()} is {@code "timeout"}, resume later with
 * {@code since = }{@link #cursor()}. On {@code "matched"}, {@link #message()}
 * holds the full message and {@link #code()} / {@link #links()} carry the
 * extracted verification code / links when the wait was for one of those.
 * {@link #raw()} keeps the complete server payload.
 */
public record WaitResult(String status, Map<String, Object> message, String code,
                         List<Object> links, Long waitedMs, String forTarget, String cursor,
                         Map<String, Object> raw) {

    public boolean matched() { return "matched".equals(status); }
    public boolean timedOut() { return "timeout".equals(status); }

    static WaitResult from(Map<String, Object> m, String forTarget) {
        return new WaitResult(
                Json.str(m, "status"),
                Json.map(m.get("message")),
                Json.str(m, "code"),
                Json.list(m.get("links")),
                Json.lng(m, "waited_ms"),
                Json.str(m, "for") != null ? Json.str(m, "for") : forTarget,
                Json.str(m, "cursor"),
                m);
    }

    static WaitResult timeout(long waitedMs, String forTarget, String cursor) {
        Map<String, Object> raw = Json.obj(
                "status", "timeout", "waited_ms", waitedMs, "for", forTarget, "cursor", cursor);
        return new WaitResult("timeout", null, null, null, waitedMs, forTarget, cursor, raw);
    }
}
