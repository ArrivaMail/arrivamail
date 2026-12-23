package com.arrivamail;

import java.util.Map;

/**
 * An inbox as returned by {@code POST /v1/inboxes} / {@code GET /v1/inboxes/{id}}.
 * The {@link #raw()} map keeps every field the server sent, so new server
 * fields are never lost by this typed view.
 */
public record Inbox(String id, String address, String inboxToken, String expiresAt,
                    Map<String, Object> raw) {

    static Inbox from(Map<String, Object> m) {
        return new Inbox(
                Json.str(m, "id"),
                Json.str(m, "address"),
                Json.str(m, "inbox_token"),
                Json.str(m, "expires_at"),
                m);
    }
}
