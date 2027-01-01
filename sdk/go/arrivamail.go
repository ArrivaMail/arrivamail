// Package arrivamail is a thin, standard-library-only Go client for
// ArrivaMail, the receive-first email API for AI agents.
//
// Golden path (two SDK calls):
//
//	client, err := arrivamail.NewClient("", "") // ARRIVAMAIL_API_KEY / ARRIVAMAIL_BASE_URL
//	if err != nil { log.Fatal(err) }
//	inbox, err := client.CreateInbox(ctx, nil)                 // call 1
//	// … use inbox.Address in a third-party signup …
//	result, err := client.WaitForCode(ctx, inbox.ID, nil)      // call 2
//	fmt.Println(result.Code)
//
// Every method mirrors one REST route (see app/openapi.json and
// sdk/SDK_CONTRACT.md). API failures are returned as *Error carrying the
// server's typed error shape; a wait timeout is a result, never an error.
package arrivamail

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

// DefaultBaseURL is used when neither the constructor argument nor
// ARRIVAMAIL_BASE_URL provides a base URL.
const DefaultBaseURL = "https://api.arrivamail.com"

// Error is the typed ArrivaMail error. It is parsed from the server's
// {error:{code,message,next_action,request_id,details}} body; network
// failures use Code "network_error" and a missing API key uses
// Code "missing_api_key".
type Error struct {
	Status     int             `json:"-"`
	Code       string          `json:"code"`
	Message    string          `json:"message"`
	NextAction string          `json:"next_action,omitempty"`
	RequestID  string          `json:"request_id,omitempty"`
	Details    json.RawMessage `json:"details,omitempty"`
}

func (e *Error) Error() string {
	if e.Status > 0 {
		return fmt.Sprintf("arrivamail: %s (HTTP %d): %s", e.Code, e.Status, e.Message)
	}
	return fmt.Sprintf("arrivamail: %s: %s", e.Code, e.Message)
}

// ArrivaMailError is an alias for Error, matching the cross-language
// contract name.
type ArrivaMailError = Error

// Option customises a Client at construction time.
type Option func(*Client)

// WithHTTPClient sets the HTTP client used for requests. The default
// client has a 135s timeout so it outlives the server's 120s wait hold.
func WithHTTPClient(hc *http.Client) Option {
	return func(c *Client) {
		if hc != nil {
			c.httpClient = hc
		}
	}
}

// Client is a ArrivaMail API client. It is safe for concurrent use.
type Client struct {
	apiKey     string
	baseURL    string
	httpClient *http.Client

	// marks holds, per inbox created by this client, the instant after which
	// mail is new. It starts at creation and moves to each message a wait
	// returns, so a code that lands before the wait begins is never missed
	// and a code already returned is never returned twice.
	mu    sync.Mutex
	marks map[string]string
}

// NewClient creates a Client. Empty apiKey / baseURL fall back to the
// ARRIVAMAIL_API_KEY / ARRIVAMAIL_BASE_URL environment variables; an empty
// base URL then falls back to DefaultBaseURL. A missing API key returns
// a *Error with Code "missing_api_key".
func NewClient(apiKey, baseURL string, opts ...Option) (*Client, error) {
	if apiKey == "" {
		apiKey = os.Getenv("ARRIVAMAIL_API_KEY")
	}
	if baseURL == "" {
		baseURL = os.Getenv("ARRIVAMAIL_BASE_URL")
	}
	if baseURL == "" {
		baseURL = DefaultBaseURL
	}
	if apiKey == "" {
		return nil, &Error{
			Code:       "missing_api_key",
			Message:    "ArrivaMail: apiKey is required (an ak_live_… / ak_test_… key, an inbox token, or the bootstrap secret).",
			NextAction: "Pass apiKey to NewClient or set ARRIVAMAIL_API_KEY.",
		}
	}
	c := &Client{
		apiKey:     apiKey,
		baseURL:    strings.TrimRight(baseURL, "/"),
		httpClient: &http.Client{Timeout: 135 * time.Second, CheckRedirect: noRedirect},
	}
	if !secureBase(c.baseURL) {
		return nil, &Error{
			Code:       "insecure_base_url",
			Message:    "ArrivaMail: baseURL must use https (plain http is accepted only for localhost), so an API key is never sent unencrypted.",
			NextAction: "Use https://api.arrivamail.com.",
		}
	}
	for _, opt := range opts {
		opt(c)
	}
	return c, nil
}

// Version is the client version, sent in the User-Agent header.
const Version = "0.2.1"

// noRedirect: the API never redirects, so a 3xx is returned as an error
// instead of carrying the key anywhere else.
func noRedirect(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }

func secureBase(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" {
		return false
	}
	if u.Scheme == "https" {
		return true
	}
	h := u.Hostname()
	return u.Scheme == "http" && (h == "localhost" || h == "127.0.0.1" || h == "::1")
}

func (c *Client) mark(inboxID, at string) {
	if inboxID == "" || at == "" {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.marks == nil || len(c.marks) >= 10000 {
		c.marks = map[string]string{}
	}
	c.marks[inboxID] = at
}

func (c *Client) markOf(inboxID string) string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.marks[inboxID]
}

// BaseURL returns the client's base URL (no trailing slash).
func (c *Client) BaseURL() string { return c.baseURL }

// CallOption customises a single call.
type CallOption func(*callOptions)

type callOptions struct {
	idempotencyKey string
}

// WithIdempotencyKey passes key as the Idempotency-Key header. The
// server replays the first response for the same key+body, returns
// 409 idempotency_conflict for the same key with a different body, and
// 409 idempotency_in_flight while the first request is still running.
func WithIdempotencyKey(key string) CallOption {
	return func(o *callOptions) { o.idempotencyKey = key }
}

func resolveCallOptions(opts []CallOption) callOptions {
	var o callOptions
	for _, fn := range opts {
		fn(&o)
	}
	return o
}

// do performs one HTTP request and returns the raw JSON body. Non-2xx
// responses and transport failures are returned as *Error.
func (c *Client) do(ctx context.Context, method, path string, body any, opts callOptions) (json.RawMessage, error) {
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return nil, &Error{Code: "validation_failed", Message: fmt.Sprintf("arrivamail: encoding request body: %v", err), NextAction: "Fix the request body and retry."}
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reader)
	if err != nil {
		return nil, &Error{Code: "validation_failed", Message: fmt.Sprintf("arrivamail: building request: %v", err), NextAction: "Check the method, path and base URL."}
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("User-Agent", "arrivamail-go/"+Version)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if opts.idempotencyKey != "" {
		req.Header.Set("Idempotency-Key", opts.idempotencyKey)
	}
	resp, err := c.httpClient.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, &Error{Code: "network_error", Message: fmt.Sprintf("ArrivaMail: request to %s failed: %v", path, err), NextAction: "Check base URL / network and retry."}
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, &Error{Code: "network_error", Message: fmt.Sprintf("ArrivaMail: reading response from %s failed: %v", path, err), NextAction: "Check base URL / network and retry."}
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		werr := &Error{Status: resp.StatusCode, Code: fmt.Sprintf("http_%d", resp.StatusCode), Message: fmt.Sprintf("ArrivaMail: HTTP %d on %s %s", resp.StatusCode, method, path)}
		var envelope struct {
			Error *Error `json:"error"`
		}
		if len(raw) > 0 && json.Unmarshal(raw, &envelope) == nil && envelope.Error != nil {
			werr = envelope.Error
			werr.Status = resp.StatusCode
			if werr.Code == "" {
				werr.Code = fmt.Sprintf("http_%d", resp.StatusCode)
			}
			if werr.Message == "" {
				werr.Message = fmt.Sprintf("ArrivaMail: HTTP %d on %s %s", resp.StatusCode, method, path)
			}
		}
		return nil, werr
	}
	if len(raw) == 0 {
		return nil, nil
	}
	return json.RawMessage(raw), nil
}

// decode unmarshals raw into T, keeping the verbatim body when T has a
// Raw field set via setRaw.
func decode[T any](raw json.RawMessage, out *T) error {
	if raw == nil {
		return nil
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return &Error{Code: "network_error", Message: fmt.Sprintf("arrivamail: decoding response: %v", err), NextAction: "Retry; if this persists, inspect the raw response via Request."}
	}
	return nil
}

func query(params map[string]string) string {
	v := url.Values{}
	for k, val := range params {
		if val != "" {
			v.Set(k, val)
		}
	}
	if s := v.Encode(); s != "" {
		return "?" + s
	}
	return ""
}

func esc(s string) string { return url.PathEscape(s) }

// Request is the generic escape hatch: any method + path (paths include
// /v1), with an optional JSON body. It returns the raw JSON response.
func (c *Client) Request(ctx context.Context, method, path string, body any, opts ...CallOption) (json.RawMessage, error) {
	return c.do(ctx, method, path, body, resolveCallOptions(opts))
}

// ---- accounts & API keys -------------------------------------------------

// CreateAccount provisions an account: POST /v1/accounts. Any Extra
// fields on the request are merged into the body verbatim.
func (c *Client) CreateAccount(ctx context.Context, reqBody *CreateAccountRequest, opts ...CallOption) (json.RawMessage, error) {
	body := map[string]any{}
	if reqBody != nil {
		raw, err := json.Marshal(reqBody)
		if err != nil {
			return nil, &Error{Code: "validation_failed", Message: fmt.Sprintf("arrivamail: encoding request body: %v", err)}
		}
		if err := json.Unmarshal(raw, &body); err != nil {
			return nil, &Error{Code: "validation_failed", Message: fmt.Sprintf("arrivamail: encoding request body: %v", err)}
		}
		for k, v := range reqBody.Extra {
			body[k] = v
		}
	}
	return c.do(ctx, http.MethodPost, "/v1/accounts", body, resolveCallOptions(opts))
}

// CreateAPIKey mints an API key: POST /v1/api-keys. Pass
// &CreateAPIKeyRequest{Mode: "test"} for an ak_test_… key.
func (c *Client) CreateAPIKey(ctx context.Context, reqBody *CreateAPIKeyRequest, opts ...CallOption) (*APIKey, error) {
	if reqBody == nil {
		reqBody = &CreateAPIKeyRequest{}
	}
	raw, err := c.do(ctx, http.MethodPost, "/v1/api-keys", reqBody, resolveCallOptions(opts))
	if err != nil {
		return nil, err
	}
	out := &APIKey{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	// Some deployments return the secret under "key"; APIKey covers both.
	return out, nil
}

// ListAPIKeys lists API keys: GET /v1/api-keys.
func (c *Client) ListAPIKeys(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/api-keys", nil, callOptions{})
}

// DeleteAPIKey deletes an API key: DELETE /v1/api-keys/{id}.
func (c *Client) DeleteAPIKey(ctx context.Context, id string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodDelete, "/v1/api-keys/"+esc(id), nil, callOptions{})
}

// ---- inboxes ---------------------------------------------------------------

// CreateInbox creates an inbox: POST /v1/inboxes. The address is live
// for receiving immediately.
func (c *Client) CreateInbox(ctx context.Context, reqBody *CreateInboxRequest, opts ...CallOption) (*Inbox, error) {
	body := any(map[string]any{})
	if reqBody != nil {
		body = reqBody
	}
	raw, err := c.do(ctx, http.MethodPost, "/v1/inboxes", body, resolveCallOptions(opts))
	if err != nil {
		return nil, err
	}
	out := &Inbox{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	c.mark(out.ID, out.CreatedAt)
	return out, nil
}

// ListInboxes lists inboxes: GET /v1/inboxes.
func (c *Client) ListInboxes(ctx context.Context) (*ListResponse[Inbox], error) {
	raw, err := c.do(ctx, http.MethodGet, "/v1/inboxes", nil, callOptions{})
	if err != nil {
		return nil, err
	}
	out := &ListResponse[Inbox]{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// GetInbox fetches one inbox: GET /v1/inboxes/{id}.
func (c *Client) GetInbox(ctx context.Context, inboxID string) (*Inbox, error) {
	raw, err := c.do(ctx, http.MethodGet, "/v1/inboxes/"+esc(inboxID), nil, callOptions{})
	if err != nil {
		return nil, err
	}
	out := &Inbox{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// DeleteInbox deletes an inbox: DELETE /v1/inboxes/{id}.
func (c *Client) DeleteInbox(ctx context.Context, inboxID string) (*DeletedResult, error) {
	raw, err := c.do(ctx, http.MethodDelete, "/v1/inboxes/"+esc(inboxID), nil, callOptions{})
	if err != nil {
		return nil, err
	}
	out := &DeletedResult{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// ---- messages ------------------------------------------------------------

// ListMessages lists messages in an inbox: GET /v1/inboxes/{id}/messages.
func (c *Client) ListMessages(ctx context.Context, inboxID string, o *ListMessagesOptions) (*ListResponse[Message], error) {
	params := map[string]string{}
	if o != nil {
		params["direction"] = o.Direction
		params["label"] = o.Label
		params["from_contains"] = o.FromContains
		params["subject_contains"] = o.SubjectContains
		params["q"] = o.Q
		if o.Unread != nil {
			params["unread"] = strconv.FormatBool(*o.Unread)
		}
		if o.Limit != nil {
			params["limit"] = strconv.Itoa(*o.Limit)
		}
		if o.IncludeHeld != nil {
			params["include_held"] = strconv.FormatBool(*o.IncludeHeld)
		}
	}
	raw, err := c.do(ctx, http.MethodGet, "/v1/inboxes/"+esc(inboxID)+"/messages"+query(params), nil, callOptions{})
	if err != nil {
		return nil, err
	}
	out := &ListResponse[Message]{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// GetMessage fetches a full message: GET /v1/messages/{id}. Fetching
// marks the message read unless markRead is false.
func (c *Client) GetMessage(ctx context.Context, messageID string, markRead *bool) (*Message, error) {
	params := map[string]string{}
	if markRead != nil && !*markRead {
		params["mark_read"] = "false"
	}
	raw, err := c.do(ctx, http.MethodGet, "/v1/messages/"+esc(messageID)+query(params), nil, callOptions{})
	if err != nil {
		return nil, err
	}
	out := &Message{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// Send sends a message: POST /v1/messages/send.
func (c *Client) Send(ctx context.Context, reqBody *SendRequest, opts ...CallOption) (*Message, error) {
	raw, err := c.do(ctx, http.MethodPost, "/v1/messages/send", reqBody, resolveCallOptions(opts))
	if err != nil {
		return nil, err
	}
	out := &Message{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// Reply replies to a message: POST /v1/messages/{id}/reply. Threading
// headers are set server-side.
func (c *Client) Reply(ctx context.Context, messageID string, reqBody *ReplyRequest, opts ...CallOption) (*Message, error) {
	if reqBody == nil {
		reqBody = &ReplyRequest{}
	}
	raw, err := c.do(ctx, http.MethodPost, "/v1/messages/"+esc(messageID)+"/reply", reqBody, resolveCallOptions(opts))
	if err != nil {
		return nil, err
	}
	out := &Message{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// ---- wait ------------------------------------------------------------------

// WaitFor blocks for a matching inbound message:
// GET /v1/inboxes/{id}/wait?for=…
//
// TimeoutSeconds is a TOTAL timeout (default 60s). The server holds each
// request at most 120s, so WaitFor loops — hold = min(120, remaining),
// advancing with the returned cursor as Since — until a match or the
// deadline. A timeout is a result, never an error:
// {status:"timeout", waited_ms, for, cursor}, resumable via Since.
func (c *Client) WaitFor(ctx context.Context, inboxID string, o *WaitForOptions) (*WaitResult, error) {
	if inboxID == "" {
		return nil, &Error{Code: "validation_failed", Message: "WaitFor: inboxID is required.", NextAction: "Pass the ID returned by CreateInbox."}
	}
	want := "message"
	timeoutS := 60
	var fromContains, subjectContains, cursor string
	if o != nil {
		if o.For != "" {
			want = o.For
		}
		if o.TimeoutSeconds > 0 {
			timeoutS = o.TimeoutSeconds
		}
		fromContains, subjectContains, cursor = o.FromContains, o.SubjectContains, o.Since
	}
	if cursor == "" {
		cursor = c.markOf(inboxID)
	}
	deadline := time.Now().Add(time.Duration(timeoutS) * time.Second)
	var last *WaitResult
	for {
		remaining := time.Until(deadline)
		remainingS := int((remaining + time.Second - 1) / time.Second)
		if remainingS < 1 {
			remainingS = 1
		}
		holdS := remainingS
		if holdS > 120 {
			holdS = 120
		}
		params := map[string]string{
			"for": want, "timeout": strconv.Itoa(holdS), "since": cursor,
			"from_contains": fromContains, "subject_contains": subjectContains,
		}
		raw, err := c.do(ctx, http.MethodGet, "/v1/inboxes/"+esc(inboxID)+"/wait"+query(params), nil, callOptions{})
		if err != nil {
			return nil, err
		}
		result := &WaitResult{Raw: raw}
		if err := decode(raw, result); err != nil {
			return nil, err
		}
		if result.Status == "matched" {
			if result.Message != nil && c.markOf(inboxID) != "" {
				c.mark(inboxID, result.Message.ReceivedAt)
			}
			return result, nil
		}
		last = result
		if result.Cursor != nil && *result.Cursor != "" {
			cursor = *result.Cursor
		}
		if !time.Now().Before(deadline) {
			if last != nil {
				return last, nil
			}
			return &WaitResult{Status: "timeout", WaitedMs: int64(timeoutS) * 1000, For: want}, nil
		}
		// If the server answered early, pause before asking again.
		pause := time.Until(deadline)
		if pause > time.Second {
			pause = time.Second
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(pause):
		}
	}
}

// WaitForCode is WaitFor with For="code"; the extracted code is in
// WaitResult.Code.
func (c *Client) WaitForCode(ctx context.Context, inboxID string, o *WaitForOptions) (*WaitResult, error) {
	opts := WaitForOptions{For: "code"}
	if o != nil {
		opts = *o
		opts.For = "code"
	}
	return c.WaitFor(ctx, inboxID, &opts)
}

// WaitForLink is WaitFor with For="link"; extracted links are in
// WaitResult.Links.
func (c *Client) WaitForLink(ctx context.Context, inboxID string, o *WaitForOptions) (*WaitResult, error) {
	opts := WaitForOptions{For: "link"}
	if o != nil {
		opts = *o
		opts.For = "link"
	}
	return c.WaitFor(ctx, inboxID, &opts)
}

// WaitForMessage is WaitFor with For="message".
func (c *Client) WaitForMessage(ctx context.Context, inboxID string, o *WaitForOptions) (*WaitResult, error) {
	opts := WaitForOptions{For: "message"}
	if o != nil {
		opts = *o
		opts.For = "message"
	}
	return c.WaitFor(ctx, inboxID, &opts)
}

// ---- sandbox ---------------------------------------------------------------

// Simulate injects a simulated inbound message (test keys only):
// POST /v1/sandbox/inboxes/{id}/simulate. Scenario "code" yields the
// deterministic code 042069 by default.
func (c *Client) Simulate(ctx context.Context, inboxID string, reqBody *SimulateRequest, opts ...CallOption) (*SimulateResult, error) {
	body := &SimulateRequest{Scenario: "code"}
	if reqBody != nil {
		body = reqBody
		if body.Scenario == "" {
			body.Scenario = "code"
		}
	}
	raw, err := c.do(ctx, http.MethodPost, "/v1/sandbox/inboxes/"+esc(inboxID)+"/simulate", body, resolveCallOptions(opts))
	if err != nil {
		return nil, err
	}
	out := &SimulateResult{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// ---- verification jobs -----------------------------------------------------

// VerificationJob creates a verification job: POST /v1/jobs/verification.
// Any Extra fields on the request are merged into the body verbatim.
func (c *Client) VerificationJob(ctx context.Context, reqBody *VerificationJobRequest, opts ...CallOption) (*Job, error) {
	body := map[string]any{}
	if reqBody != nil {
		rawBody, err := json.Marshal(reqBody)
		if err != nil {
			return nil, &Error{Code: "validation_failed", Message: fmt.Sprintf("arrivamail: encoding request body: %v", err)}
		}
		if err := json.Unmarshal(rawBody, &body); err != nil {
			return nil, &Error{Code: "validation_failed", Message: fmt.Sprintf("arrivamail: encoding request body: %v", err)}
		}
		for k, v := range reqBody.Extra {
			body[k] = v
		}
	}
	raw, err := c.do(ctx, http.MethodPost, "/v1/jobs/verification", body, resolveCallOptions(opts))
	if err != nil {
		return nil, err
	}
	out := &Job{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// CheckVerificationJob runs one verification check:
// POST /v1/jobs/verification/{id}/check.
func (c *Client) CheckVerificationJob(ctx context.Context, jobID string, opts ...CallOption) (*Job, error) {
	raw, err := c.do(ctx, http.MethodPost, "/v1/jobs/verification/"+esc(jobID)+"/check", map[string]any{}, resolveCallOptions(opts))
	if err != nil {
		return nil, err
	}
	out := &Job{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// GetJob fetches a job: GET /v1/jobs/{id}.
func (c *Client) GetJob(ctx context.Context, jobID string) (*Job, error) {
	raw, err := c.do(ctx, http.MethodGet, "/v1/jobs/"+esc(jobID), nil, callOptions{})
	if err != nil {
		return nil, err
	}
	out := &Job{Raw: raw}
	if err := decode(raw, out); err != nil {
		return nil, err
	}
	return out, nil
}

// ListJobs lists jobs: GET /v1/jobs.
func (c *Client) ListJobs(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/jobs", nil, callOptions{})
}

// ---- account / usage ---------------------------------------------------------

// Me returns the caller's account view: GET /v1/me.
func (c *Client) Me(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/me", nil, callOptions{})
}

// Usage returns usage for the caller's account: GET /v1/me/usage.
func (c *Client) Usage(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/me/usage", nil, callOptions{})
}

// UsageSummary returns the usage summary: GET /v1/usage.
func (c *Client) UsageSummary(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/usage", nil, callOptions{})
}

// UsageJobs returns the per-job pricing rollup: GET /v1/usage/jobs.
func (c *Client) UsageJobs(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/usage/jobs", nil, callOptions{})
}

// ---- 2026-12-16 SDK refresh: provision / claim / webhooks / migrate / compare --
// Named methods for the surfaces the first pass left to the escape hatch.
// The provision, claim-token and compare routes are public by design (the
// server ignores any Authorization header on them); the claim-session
// methods must be called on a client constructed with the SPONSOR SESSION
// token as its key — that session is the credential for those routes.

// Provision mints a sandbox-live account + API key in one call with NO
// credential (POST /v1/sandbox/provision) — step 0 of the golden path.
// It is a package-level function because it runs before any key exists;
// the placeholder key below satisfies NewClient only and the response's
// api_key is the credential to build the real client with.
func Provision(ctx context.Context, baseURL, name string) (json.RawMessage, error) {
	c, err := NewClient("ak_live_provision_placeholder", baseURL)
	if err != nil {
		return nil, err
	}
	body := map[string]any{}
	if name != "" {
		body["name"] = name
	}
	return c.do(ctx, http.MethodPost, "/v1/sandbox/provision", body, callOptions{})
}

// ProvisionSandbox is the method twin of Provision (the route ignores auth).
func (c *Client) ProvisionSandbox(ctx context.Context, name string) (json.RawMessage, error) {
	body := map[string]any{}
	if name != "" {
		body["name"] = name
	}
	return c.do(ctx, http.MethodPost, "/v1/sandbox/provision", body, callOptions{})
}

// ResumeVerificationJob resumes a job: "waiting" is nudged with one
// check; "timeout" is re-run as a fresh job on the same inbox with the
// same matchers (timeouts are never charged); completed/refused jobs are
// terminal and returned as-is.
func (c *Client) ResumeVerificationJob(ctx context.Context, jobID string, timeoutS int) (*Job, error) {
	job, err := c.GetJob(ctx, jobID)
	if err != nil {
		return nil, err
	}
	switch job.Status {
	case "waiting":
		return c.CheckVerificationJob(ctx, jobID)
	case "timeout":
		var prev struct {
			FromContains    string `json:"from_contains"`
			SubjectContains string `json:"subject_contains"`
		}
		_ = json.Unmarshal(job.Raw, &prev)
		if timeoutS <= 0 {
			timeoutS = 300
		}
		return c.VerificationJob(ctx, &VerificationJobRequest{
			InboxID: job.InboxID, TimeoutS: &timeoutS,
			Extra: map[string]any{"from_contains": prev.FromContains, "subject_contains": prev.SubjectContains},
		})
	default:
		return job, nil
	}
}

// ClaimAccount claims the caller's account: POST /v1/account/claim
// (operator keys; a self-provisioned sandbox key can never claim itself —
// that path is ClaimStart/ClaimConfirm with the provision claim token).
func (c *Client) ClaimAccount(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/account/claim", map[string]any{}, callOptions{})
}

// ClaimStart submits the sponsor email for a claim token; a 6-digit code
// is emailed to it: POST /v1/claim/{token}/start.
func (c *Client) ClaimStart(ctx context.Context, token, email, accountName string) (json.RawMessage, error) {
	body := map[string]any{"email": email}
	if accountName != "" {
		body["account_name"] = accountName
	}
	return c.do(ctx, http.MethodPost, "/v1/claim/"+esc(token)+"/start", body, callOptions{})
}

// ClaimConfirm completes a claim with the emailed code and returns the
// sponsor session: POST /v1/claim/{token}/confirm.
func (c *Client) ClaimConfirm(ctx context.Context, token, code string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/claim/"+esc(token)+"/confirm", map[string]any{"code": code}, callOptions{})
}

// ClaimSignin starts magic-link re-entry: POST /v1/claim/signin.
func (c *Client) ClaimSignin(ctx context.Context, email string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/claim/signin", map[string]any{"email": email}, callOptions{})
}

// ClaimSigninConfirm completes re-entry: POST /v1/claim/signin/confirm.
func (c *Client) ClaimSigninConfirm(ctx context.Context, email, code string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/claim/signin/confirm", map[string]any{"email": email, "code": code}, callOptions{})
}

// ClaimSession returns the sponsor-session view: GET /v1/claim/session.
// Call it on a client whose key IS the sponsor session token.
func (c *Client) ClaimSession(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/claim/session", nil, callOptions{})
}

// ClaimDomains lists the sponsor's domains: GET /v1/claim/domains
// (session-keyed client, see ClaimSession).
func (c *Client) ClaimDomains(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/claim/domains", nil, callOptions{})
}

// ClaimAddDomain starts guided domain setup: POST /v1/claim/domains
// (session-keyed client, see ClaimSession).
func (c *Client) ClaimAddDomain(ctx context.Context, domain string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/claim/domains", map[string]any{"domain": domain}, callOptions{})
}

// ClaimVerifyDomain runs real per-record DNS verification:
// POST /v1/claim/domains/{id}/verify (session-keyed client).
func (c *Client) ClaimVerifyDomain(ctx context.Context, domainID string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/claim/domains/"+esc(domainID)+"/verify", map[string]any{}, callOptions{})
}

// CreateWebhook registers a webhook endpoint: POST /v1/webhooks.
// The signing secret is returned exactly once, in this response.
func (c *Client) CreateWebhook(ctx context.Context, body any, opts ...CallOption) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/webhooks", body, resolveCallOptions(opts))
}

// ListWebhooks lists webhook endpoints: GET /v1/webhooks.
func (c *Client) ListWebhooks(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/webhooks", nil, callOptions{})
}

// DeleteWebhook removes a webhook endpoint: DELETE /v1/webhooks/{id}.
func (c *Client) DeleteWebhook(ctx context.Context, id string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodDelete, "/v1/webhooks/"+esc(id), nil, callOptions{})
}

// RotateWebhookSecret rotates a webhook's signing secret:
// POST /v1/webhooks/{id}/rotate-secret (new secret returned once).
func (c *Client) RotateWebhookSecret(ctx context.Context, id string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/webhooks/"+esc(id)+"/rotate-secret", map[string]any{}, callOptions{})
}

// EnableWebhook re-enables a webhook endpoint: POST /v1/webhooks/{id}/enable.
func (c *Client) EnableWebhook(ctx context.Context, id string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/webhooks/"+esc(id)+"/enable", map[string]any{}, callOptions{})
}

// ReplayWebhook replays a stored delivery: POST /v1/webhooks/{id}/replay.
func (c *Client) ReplayWebhook(ctx context.Context, id string, body any) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/webhooks/"+esc(id)+"/replay", body, callOptions{})
}

// ProcessWebhooks drains pending deliveries now: POST /v1/webhooks/process.
func (c *Client) ProcessWebhooks(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/webhooks/process", map[string]any{}, callOptions{})
}

// ListDeadLetter lists exhausted deliveries (the DLQ):
// GET /v1/webhooks/dead-letter.
func (c *Client) ListDeadLetter(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/webhooks/dead-letter", nil, callOptions{})
}

// ReplayDeadLetter replays ONE dead-letter delivery:
// POST /v1/webhooks/dead-letter/{id}/replay.
func (c *Client) ReplayDeadLetter(ctx context.Context, deliveryID string) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/webhooks/dead-letter/"+esc(deliveryID)+"/replay", map[string]any{}, callOptions{})
}

// Migrate runs the agent migration importer from an EXPORT payload:
// POST /v1/migrations (dry-run by default; commit with dry_run=false).
func (c *Client) Migrate(ctx context.Context, body any, opts ...CallOption) (json.RawMessage, error) {
	return c.do(ctx, http.MethodPost, "/v1/migrations", body, resolveCallOptions(opts))
}

// CompareCost prices a workload on ArrivaMail, Resend and AgentMail and
// names the cheapest: GET /v1/compare/cost (public, pre-signup).
func (c *Client) CompareCost(ctx context.Context, inboxes, sendsPerMonth, receivesPerMonth, verificationJobsPerMonth int) (json.RawMessage, error) {
	path := fmt.Sprintf("/v1/compare/cost?inboxes=%d&sends_per_month=%d&receives_per_month=%d&verification_jobs_per_month=%d",
		inboxes, sendsPerMonth, receivesPerMonth, verificationJobsPerMonth)
	return c.do(ctx, http.MethodGet, path, nil, callOptions{})
}

// SponsorReport returns the sponsor artefact: GET /v1/usage/sponsor-report.
func (c *Client) SponsorReport(ctx context.Context) (json.RawMessage, error) {
	return c.do(ctx, http.MethodGet, "/v1/usage/sponsor-report", nil, callOptions{})
}
