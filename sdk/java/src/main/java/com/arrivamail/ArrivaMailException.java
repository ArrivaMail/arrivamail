package com.arrivamail;

import java.util.Map;

/**
 * Typed ArrivaMail error, parsed from the server's error shape
 * {@code { "error": { "code", "message", "next_action", "request_id", "details"? } }}.
 *
 * <p>This is an <b>unchecked</b> exception (extends {@link RuntimeException}).
 * Rationale: the Node and Python reference clients raise/throw without any
 * checked-exception ceremony, and a checked exception on every method of a
 * thin agent-facing client would force try/catch noise around the common
 * golden path without adding safety -- agents branch on {@link #code()} in a
 * catch block either way. Callers who want to handle errors catch
 * {@code ArrivaMailException} explicitly; nothing is ever thrown raw.
 *
 * <p>Network failures surface as {@code code = "network_error"} with
 * {@code status = 0}. A missing API key surfaces as
 * {@code code = "missing_api_key"} before any request is made.
 */
public class ArrivaMailException extends RuntimeException {

    private final int status;
    private final String code;
    private final String nextAction;
    private final String requestId;
    private final transient Map<String, Object> details;

    public ArrivaMailException(int status, String code, String message,
                             String nextAction, String requestId, Map<String, Object> details) {
        super(message != null ? message : code);
        this.status = status;
        this.code = code;
        this.nextAction = nextAction;
        this.requestId = requestId;
        this.details = details;
    }

    /** HTTP status, or 0 for client-side / network errors. */
    public int status() { return status; }

    /** Machine-readable error code, e.g. {@code "idempotency_conflict"}, {@code "network_error"}. */
    public String code() { return code; }

    /** What the caller should do next, per the server (may be null). */
    public String nextAction() { return nextAction; }

    /** Server request id for support/debugging (may be null). */
    public String requestId() { return requestId; }

    /** Optional structured details from the server (may be null). */
    public Map<String, Object> details() { return details; }

    static ArrivaMailException network(String message) {
        return new ArrivaMailException(0, "network_error", message,
                "Check baseUrl / network and retry.", null, null);
    }

    static ArrivaMailException missingApiKey() {
        return new ArrivaMailException(0, "missing_api_key",
                "ArrivaMail: apiKey is required (an ak_live_... / ak_test_... key, an inbox token, or the bootstrap secret).",
                "Pass apiKey to the builder or set ARRIVAMAIL_API_KEY.", null, null);
    }

    @Override
    public String toString() {
        return "ArrivaMailException{status=" + status + ", code=" + code
                + ", message=" + getMessage()
                + (requestId != null ? ", request_id=" + requestId : "") + "}";
    }
}
