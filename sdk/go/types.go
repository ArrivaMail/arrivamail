package arrivamail

import "encoding/json"

// Inbox is a ArrivaMail inbox as returned by POST/GET /v1/inboxes.
type Inbox struct {
	ID             string   `json:"id"`
	Address        string   `json:"address"`
	InboxToken     string   `json:"inbox_token,omitempty"`
	Label          *string  `json:"label,omitempty"`
	Labels         []string `json:"labels,omitempty"`
	Persistent     bool     `json:"persistent,omitempty"`
	ExpiresAt      *string  `json:"expires_at,omitempty"`
	PodID          *string  `json:"pod_id,omitempty"`
	CreatedAt      string   `json:"created_at,omitempty"`
	SendEnabled    bool     `json:"send_enabled,omitempty"`
	ReceiveEnabled bool     `json:"receive_enabled,omitempty"`
	Unread         int      `json:"unread,omitempty"`
	Total          int      `json:"total,omitempty"`
	// Raw is the verbatim JSON body, for fields not modelled above.
	Raw json.RawMessage `json:"-"`
}

// CreateInboxRequest is the body for CreateInbox. All fields are optional.
type CreateInboxRequest struct {
	LocalPart  string   `json:"local_part,omitempty"`
	Domain     string   `json:"domain,omitempty"`
	Label      string   `json:"label,omitempty"`
	Labels     []string `json:"labels,omitempty"`
	TTLHours   *int     `json:"ttl_hours,omitempty"`
	Persistent *bool    `json:"persistent,omitempty"`
}

// CreateAccountRequest is the body for CreateAccount (POST /v1/accounts,
// operator/bootstrap provisioning).
type CreateAccountRequest struct {
	Email string         `json:"email,omitempty"`
	Name  string         `json:"name,omitempty"`
	Tier  string         `json:"tier,omitempty"`
	Extra map[string]any `json:"-"`
}

// CreateAPIKeyRequest is the body for CreateAPIKey. Set Mode to "test"
// to mint an ak_test_… key (required for Simulate).
type CreateAPIKeyRequest struct {
	Mode   string   `json:"mode,omitempty"`
	Label  string   `json:"label,omitempty"`
	Scopes []string `json:"scopes,omitempty"`
}

// APIKey is the result of CreateAPIKey. APIKey (the secret) is shown once.
type APIKey struct {
	ID        string          `json:"id,omitempty"`
	APIKey    string          `json:"api_key,omitempty"`
	Key       string          `json:"key,omitempty"`
	Mode      string          `json:"mode,omitempty"`
	Label     string          `json:"label,omitempty"`
	Scopes    []string        `json:"scopes,omitempty"`
	CreatedAt string          `json:"created_at,omitempty"`
	Raw       json.RawMessage `json:"-"`
}

// Address is an email address with an optional display name.
type Address struct {
	Address string  `json:"address"`
	Name    *string `json:"name,omitempty"`
}

// UnmarshalJSON accepts both wire shapes the API uses for an address:
// the object form ({"address": "…", "name": "…"}) on stored messages and
// the bare string form ("quiet-meadow-100@agents.arrivamail.com") on send
// receipts. Without this, Send failed client-side decoding its own
// successful response (found by the docs-breadth live-flow check,
// 2026-12-17).
func (a *Address) UnmarshalJSON(data []byte) error {
	var s string
	if err := json.Unmarshal(data, &s); err == nil {
		a.Address = s
		a.Name = nil
		return nil
	}
	type addressAlias Address
	var obj addressAlias
	if err := json.Unmarshal(data, &obj); err != nil {
		return err
	}
	*a = Address(obj)
	return nil
}

// Message is a full message as returned by GET /v1/messages/{id}.
type Message struct {
	ID              string            `json:"id"`
	InboxID         string            `json:"inbox_id,omitempty"`
	Direction       string            `json:"direction,omitempty"`
	Status          string            `json:"status,omitempty"`
	From            Address           `json:"from,omitempty"`
	To              []string          `json:"to,omitempty"`
	Subject         string            `json:"subject,omitempty"`
	Snippet         string            `json:"snippet,omitempty"`
	Text            *string           `json:"text,omitempty"`
	HTMLSanitised   *string           `json:"html_sanitised,omitempty"`
	Extracted       map[string]any    `json:"extracted,omitempty"`
	Labels          []string          `json:"labels,omitempty"`
	HasAttachments  bool              `json:"has_attachments,omitempty"`
	Attachments     []json.RawMessage `json:"attachments,omitempty"`
	Tags            map[string]string `json:"tags,omitempty"`
	ThreadID        *string           `json:"thread_id,omitempty"`
	MessageIDHeader string            `json:"message_id_header,omitempty"`
	InReplyTo       *string           `json:"in_reply_to,omitempty"`
	ReceivedAt      string            `json:"received_at,omitempty"`
	ReadAt          *string           `json:"read_at,omitempty"`
	CreatedAt       string            `json:"created_at,omitempty"`
	Raw             json.RawMessage   `json:"-"`
}

// ListMessagesOptions filters ListMessages.
type ListMessagesOptions struct {
	Direction       string
	Unread          *bool
	Label           string
	FromContains    string
	SubjectContains string
	Q               string
	Limit           *int
	IncludeHeld     *bool
}

// ListResponse is a cursor-paginated list envelope: {data, next_cursor, total}.
type ListResponse[T any] struct {
	Data       []T             `json:"data"`
	NextCursor *string         `json:"next_cursor,omitempty"`
	Total      *int            `json:"total,omitempty"`
	Raw        json.RawMessage `json:"-"`
}

// SendRequest is the body for Send (POST /v1/messages/send). Provide
// FromInboxID or From, plus To, Subject and Text and/or HTML.
type SendRequest struct {
	FromInboxID string            `json:"from_inbox_id,omitempty"`
	From        string            `json:"from,omitempty"`
	To          []string          `json:"to"`
	CC          []string          `json:"cc,omitempty"`
	BCC         []string          `json:"bcc,omitempty"`
	Subject     string            `json:"subject,omitempty"`
	Text        string            `json:"text,omitempty"`
	HTML        string            `json:"html,omitempty"`
	Tags        map[string]string `json:"tags,omitempty"`
	Labels      []string          `json:"labels,omitempty"`
	SendAt      string            `json:"send_at,omitempty"`
}

// ReplyRequest is the body for Reply (POST /v1/messages/{id}/reply).
type ReplyRequest struct {
	Text     string `json:"text,omitempty"`
	HTML     string `json:"html,omitempty"`
	ReplyAll bool   `json:"reply_all,omitempty"`
}

// SimulateRequest is the body for Simulate. Scenario "code" yields the
// deterministic code 042069 unless Code overrides it.
type SimulateRequest struct {
	Scenario string `json:"scenario,omitempty"`
	Code     string `json:"code,omitempty"`
	From     string `json:"from,omitempty"`
	Subject  string `json:"subject,omitempty"`
	Text     string `json:"text,omitempty"`
}

// SimulateResult is the result of Simulate.
type SimulateResult struct {
	MessageIDs []string        `json:"message_ids,omitempty"`
	Raw        json.RawMessage `json:"-"`
}

// WaitForOptions configures WaitFor and its conveniences.
type WaitForOptions struct {
	// For is "message" (default), "code", "link", "reply", "invoice",
	// "tracking" or "event".
	For string
	// TimeoutSeconds is the TOTAL wait in seconds (default 60). The client
	// loops over the server's per-request hold of at most 120s.
	TimeoutSeconds  int
	FromContains    string
	SubjectContains string
	// Since resumes a previous wait from its returned cursor.
	Since string
}

// WaitResult is the result of a wait. A timeout is a result, never an
// error: Status is "timeout" and Cursor can be passed as Since to resume.
type WaitResult struct {
	Status   string            `json:"status"`
	WaitedMs int64             `json:"waited_ms,omitempty"`
	For      string            `json:"for,omitempty"`
	Message  *Message          `json:"message,omitempty"`
	Code     string            `json:"code,omitempty"`
	Links    []json.RawMessage `json:"links,omitempty"`
	Cursor   *string           `json:"cursor,omitempty"`
	Raw      json.RawMessage   `json:"-"`
}

// VerificationJobRequest is the body for VerificationJob
// (POST /v1/jobs/verification). With Trigger and TimeoutS set, the job
// runs one-call: provision → trigger → wait → priced completion.
type VerificationJobRequest struct {
	InboxID      string          `json:"inbox_id,omitempty"`
	Service      string          `json:"service,omitempty"`
	For          string          `json:"for,omitempty"`
	FromContains string          `json:"from_contains,omitempty"`
	TimeoutS     *int            `json:"timeout_s,omitempty"`
	BudgetCapUSD *float64        `json:"budget_cap_usd,omitempty"`
	Trigger      json.RawMessage `json:"trigger,omitempty"`
	Extra        map[string]any  `json:"-"`
}

// JobResult is the extracted outcome of a completed job, nested under
// "result" in the API response.
type JobResult struct {
	Code       string  `json:"code,omitempty"`
	Link       string  `json:"link,omitempty"`
	MessageID  string  `json:"message_id,omitempty"`
	Confidence float64 `json:"confidence,omitempty"`
}

// Job is a verification (or other) job as returned by the jobs endpoints.
type Job struct {
	ID        string          `json:"id,omitempty"`
	Type      string          `json:"type,omitempty"`
	Status    string          `json:"status,omitempty"`
	InboxID   string          `json:"inbox_id,omitempty"`
	Code      string          `json:"code,omitempty"`
	Result    *JobResult      `json:"result,omitempty"`
	CostUSD   float64         `json:"cost_usd,omitempty"`
	Billed    bool            `json:"billed,omitempty"`
	CreatedAt string          `json:"created_at,omitempty"`
	UpdatedAt string          `json:"updated_at,omitempty"`
	Raw       json.RawMessage `json:"-"`
}

// DeletedResult is returned by delete endpoints: {deleted: true}.
type DeletedResult struct {
	Deleted bool            `json:"deleted"`
	Raw     json.RawMessage `json:"-"`
}
