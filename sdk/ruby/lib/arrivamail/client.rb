# frozen_string_literal: true

require "net/http"
require "openssl"
require "json"
require "uri"

module ArrivaMail
  # Thin ArrivaMail client — Ruby standard library only (net/http, json, uri).
  #
  #   require "arrivamail"
  #
  #   wm = ArrivaMail::Client.new # key/base URL fall back to the environment
  #   inbox = wm.create_inbox                                  # call 1
  #   # ... use inbox["address"] in a third-party signup ...
  #   result = wm.wait_for_code(inbox["id"])                   # call 2
  #   puts result["code"]
  #
  # Every method mirrors one REST route (see app/openapi.json and
  # sdk/SDK_CONTRACT.md). API errors raise ArrivaMail::Error carrying the
  # server's typed error shape. Return values are plain Hashes with String
  # keys, exactly as parsed from the JSON response body.
  class Client
    DEFAULT_BASE_URL = "https://api.arrivamail.com"
    SERVER_HOLD_LIMIT_S = 120

    attr_reader :api_key, :base_url, :timeout

    # Keyword config, with environment fallbacks:
    #
    #   api_key:  (or ARRIVAMAIL_API_KEY) — required; an ak_live_... /
    #             ak_test_... key, an inbox token, or the bootstrap secret.
    #   base_url: (or ARRIVAMAIL_BASE_URL) — API host root; paths already
    #             include /v1. Trailing slashes are stripped.
    #   timeout:  per-request HTTP timeout in seconds (default 130, so a
    #             full 120 s server wait-hold fits inside one request).
    def initialize(api_key: nil, base_url: nil, timeout: 130)
      api_key ||= ENV["ARRIVAMAIL_API_KEY"]
      base_url ||= ENV["ARRIVAMAIL_BASE_URL"] || DEFAULT_BASE_URL
      if api_key.nil? || api_key.empty?
        raise Error.new(
          "ArrivaMail: api_key is required (ak_live_... / ak_test_... key, " \
          "inbox token, or the bootstrap secret).",
          code: "missing_api_key",
          next_action: "Pass api_key: ... or set ARRIVAMAIL_API_KEY."
        )
      end
      @api_key = api_key
      @base_url = base_url.sub(%r{/+\z}, "")
      unless secure_base?(@base_url)
        raise Error.new(
          "ArrivaMail: base_url must use https (plain http is accepted only " \
          "for localhost), so an API key is never sent unencrypted.",
          code: "insecure_base_url",
          next_action: "Use https://api.arrivamail.com."
        )
      end
      @timeout = timeout
      # Per inbox created by this client: the instant after which mail is
      # new. Starts at creation, moves to each message a wait returns, so a
      # code that lands before the wait begins is never missed and a code
      # already returned is never returned twice.
      @marks = {}
      @marks_lock = Mutex.new
    end

    # -- accounts ----------------------------------------------------------

    # POST /v1/accounts
    def create_account(idempotency_key: nil, **opts)
      request("POST", "/v1/accounts", opts, idempotency_key: idempotency_key)
    end

    # -- API keys ----------------------------------------------------------

    # POST /v1/api-keys
    def create_api_key(idempotency_key: nil, **opts)
      request("POST", "/v1/api-keys", opts, idempotency_key: idempotency_key)
    end

    # GET /v1/api-keys
    def list_api_keys
      request("GET", "/v1/api-keys")
    end

    # DELETE /v1/api-keys/{id}
    def delete_api_key(key_id)
      request("DELETE", "/v1/api-keys/#{esc(key_id)}")
    end

    # -- inboxes -----------------------------------------------------------

    # POST /v1/inboxes -> { "id", "address", "inbox_token", "expires_at", ... }
    def create_inbox(idempotency_key: nil, **opts)
      inbox = request("POST", "/v1/inboxes", opts, idempotency_key: idempotency_key)
      mark(inbox["id"], inbox["created_at"]) if inbox.is_a?(Hash)
      inbox
    end

    # GET /v1/inboxes -> { "data" => [inbox...], "next_cursor" => ... }
    def list_inboxes
      request("GET", "/v1/inboxes")
    end

    # GET /v1/inboxes/{id}
    def get_inbox(inbox_id)
      request("GET", "/v1/inboxes/#{esc(inbox_id)}")
    end

    # DELETE /v1/inboxes/{id}
    def delete_inbox(inbox_id)
      request("DELETE", "/v1/inboxes/#{esc(inbox_id)}")
    end

    # -- messages ----------------------------------------------------------

    # GET /v1/inboxes/{id}/messages
    def list_messages(inbox_id, direction: nil, unread: nil, label: nil,
                      from_contains: nil, subject_contains: nil, q: nil,
                      limit: nil, include_held: nil)
      params = {
        "direction" => direction, "unread" => unread, "label" => label,
        "from_contains" => from_contains,
        "subject_contains" => subject_contains, "q" => q,
        "limit" => limit, "include_held" => include_held
      }
      request("GET", "/v1/inboxes/#{esc(inbox_id)}/messages", params: params)
    end

    # GET /v1/messages/{id} — marks read unless mark_read: false.
    def get_message(message_id, mark_read: nil)
      params = {}
      params["mark_read"] = "false" if mark_read == false
      request("GET", "/v1/messages/#{esc(message_id)}", params: params)
    end

    # POST /v1/messages/send — body: from_inbox_id or from, plus
    # to/subject/text/html. Extra keywords (cc, bcc, tags, labels,
    # send_at, ...) pass through verbatim.
    def send(to: nil, subject: nil, text: nil, html: nil,
             from_inbox_id: nil, from: nil, idempotency_key: nil, **extra)
      body = {}
      extra.each_pair do |key, value|
        body[key] = value
      end
      body[:from_inbox_id] = from_inbox_id if from_inbox_id
      body[:from] = from if from
      body[:to] = to unless to.nil?
      body[:subject] = subject unless subject.nil?
      body[:text] = text unless text.nil?
      body[:html] = html unless html.nil?
      request("POST", "/v1/messages/send", body,
              idempotency_key: idempotency_key)
    end

    # POST /v1/messages/{id}/reply — threading is set server-side.
    def reply(message_id, text: nil, html: nil, reply_all: nil,
              idempotency_key: nil)
      body = {}
      body[:text] = text unless text.nil?
      body[:html] = html unless html.nil?
      body[:reply_all] = true if reply_all
      request("POST", "/v1/messages/#{esc(message_id)}/reply", body,
              idempotency_key: idempotency_key)
    end

    # -- waiting -----------------------------------------------------------

    # GET /v1/inboxes/{id}/wait — block for a matching inbound message.
    #
    # +timeout+ is a TOTAL budget in seconds (default 60). The server holds
    # each request at most 120 s, so this loops: hold = min(120, remaining),
    # advancing with the returned cursor as +since+, until a match or the
    # deadline. A timeout is a RESULT, never an error:
    # { "status" => "timeout", "waited_ms" => ..., "for" => ..., "cursor" => ... }
    # — resumable via since: cursor. On a match the result is
    # { "status" => "matched", "message" => ..., "code" => ..., ... }.
    #
    # The match kind is passed as for: "code" | "link" | "message"
    # (for_: and type: are accepted aliases, since +for+ is a Ruby keyword).
    def wait_for(inbox_id, timeout: 60, since: nil, from_contains: nil,
                 subject_contains: nil, **opts)
      want = opts.delete(:for) || opts.delete(:for_) || opts.delete(:type) ||
             "message"
      unless opts.empty?
        raise ArgumentError,
              "wait_for: unexpected arguments #{opts.keys.sort.inspect}"
      end
      if inbox_id.nil? || inbox_id.to_s.empty?
        raise Error.new(
          "wait_for: inbox_id is required.",
          code: "validation_failed",
          next_action: "Pass the id returned by create_inbox."
        )
      end
      deadline = monotonic + [1, timeout].max
      cursor = since || @marks_lock.synchronize { @marks[inbox_id] }
      last = nil
      loop do
        remaining = [1, (deadline - monotonic + 0.999).ceil].max
        hold = [SERVER_HOLD_LIMIT_S, remaining].min
        params = {
          "for" => want, "timeout" => hold, "since" => cursor,
          "from_contains" => from_contains,
          "subject_contains" => subject_contains
        }
        result = request("GET", "/v1/inboxes/#{esc(inbox_id)}/wait",
                         params: params, read_timeout: hold + 10)
        if result.is_a?(Hash) && result["status"] == "matched"
          known = @marks_lock.synchronize { @marks.key?(inbox_id) }
          mark(inbox_id, (result["message"] || {})["received_at"]) if known
          return result
        end

        last = result
        cursor = result["cursor"] if result.is_a?(Hash) && result["cursor"]
        break if monotonic >= deadline

        sleep 1 # If the server answered early, pause before asking again.
      end
      last || { "status" => "timeout", "waited_ms" => timeout * 1000,
                "for" => want, "cursor" => cursor }
    end

    # Convenience wrappers over wait_for.
    def wait_for_code(inbox_id, **kwargs)
      kwargs[:for] = "code"
      wait_for(inbox_id, **kwargs)
    end

    def wait_for_link(inbox_id, **kwargs)
      kwargs[:for] = "link"
      wait_for(inbox_id, **kwargs)
    end

    def wait_for_message(inbox_id, **kwargs)
      kwargs[:for] = "message"
      wait_for(inbox_id, **kwargs)
    end

    # -- sandbox (test keys only) ------------------------------------------

    # POST /v1/sandbox/inboxes/{id}/simulate — scenario "code" yields the
    # deterministic code 042069 unless code: ... overrides it.
    def simulate(inbox_id, scenario: "code", idempotency_key: nil, **opts)
      body = { scenario: scenario }
      opts.each_pair do |key, value|
        body[key] = value
      end
      request("POST", "/v1/sandbox/inboxes/#{esc(inbox_id)}/simulate", body,
              idempotency_key: idempotency_key)
    end

    # -- verification jobs ---------------------------------------------------

    # POST /v1/jobs/verification
    def verification_job(idempotency_key: nil, **opts)
      request("POST", "/v1/jobs/verification", opts,
              idempotency_key: idempotency_key)
    end

    # POST /v1/jobs/verification/{id}/check
    def check_verification_job(job_id, idempotency_key: nil, **opts)
      request("POST", "/v1/jobs/verification/#{esc(job_id)}/check", opts,
              idempotency_key: idempotency_key)
    end

    # GET /v1/jobs/{id}
    def get_job(job_id)
      request("GET", "/v1/jobs/#{esc(job_id)}")
    end

    # GET /v1/jobs
    def list_jobs(**params)
      request("GET", "/v1/jobs", params: params)
    end

    # -- account / usage -----------------------------------------------------

    # GET /v1/me
    def me
      request("GET", "/v1/me")
    end

    # GET /v1/me/usage -> { "account_id", "usage", "counts", "caps", ... }
    def usage
      request("GET", "/v1/me/usage")
    end

    # GET /v1/usage
    def usage_summary(**params)
      request("GET", "/v1/usage", params: params)
    end

    # GET /v1/usage/jobs
    def usage_jobs(**params)
      request("GET", "/v1/usage/jobs", params: params)
    end

    # -- 2026-12-16 SDK refresh: provision / claim / webhooks / migrate / compare --
    # The provision, claim-token and compare routes are public by design
    # (the server ignores any Authorization header on them); the
    # claim-session methods must be called on a client constructed with
    # the SPONSOR SESSION token as its API key.

    # POST /v1/sandbox/provision — step 0 of the golden path: NO
    # credential, NO human. Mints a fenced sandbox-live account + API key
    # (inbox #1 pre-created; claim_url for the human sponsor inside).
    def provision_sandbox(**opts)
      request("POST", "/v1/sandbox/provision", opts)
    end

    # Resume a verification job: "waiting" is nudged with one check;
    # "timeout" is re-run as a fresh job on the same inbox (timeouts are
    # never charged); completed/refused are terminal, returned as-is.
    def resume_verification_job(job_id, timeout_s: 300)
      job = get_job(job_id)
      case job["status"]
      when "waiting"
        check_verification_job(job_id)
      when "timeout"
        body = { inbox_id: job["inbox_id"], timeout_s: timeout_s.positive? ? timeout_s : 300 }
        body[:from_contains] = job["from_contains"] if job["from_contains"]
        body[:subject_contains] = job["subject_contains"] if job["subject_contains"]
        verification_job(**body)
      else
        job
      end
    end

    # POST /v1/account/claim (operator keys; a self-provisioned sandbox
    # key can never claim itself — see claim_start/claim_confirm).
    def claim_account
      request("POST", "/v1/account/claim", {})
    end

    # POST /v1/claim/{token}/start — sponsor email → emailed 6-digit code.
    def claim_start(token, email, account_name: nil)
      body = { email: email }
      body[:account_name] = account_name if account_name
      request("POST", "/v1/claim/#{esc(token)}/start", body)
    end

    # POST /v1/claim/{token}/confirm — code → claimed + sponsor session.
    def claim_confirm(token, code)
      request("POST", "/v1/claim/#{esc(token)}/confirm", { code: code })
    end

    # POST /v1/claim/signin — magic-link re-entry (enumeration-safe).
    def claim_signin(email)
      request("POST", "/v1/claim/signin", { email: email })
    end

    # POST /v1/claim/signin/confirm — code → sponsor session.
    def claim_signin_confirm(email, code)
      request("POST", "/v1/claim/signin/confirm", { email: email, code: code })
    end

    # GET /v1/claim/session — call on a client whose API key IS the
    # sponsor session token.
    def claim_session
      request("GET", "/v1/claim/session")
    end

    # GET /v1/claim/domains (session-keyed client, see claim_session).
    def claim_domains
      request("GET", "/v1/claim/domains")
    end

    # POST /v1/claim/domains (session-keyed client, see claim_session).
    def claim_add_domain(domain)
      request("POST", "/v1/claim/domains", { domain: domain })
    end

    # POST /v1/claim/domains/{id}/verify (session-keyed client).
    def claim_verify_domain(domain_id)
      request("POST", "/v1/claim/domains/#{esc(domain_id)}/verify", {})
    end

    # POST /v1/webhooks — the signing secret is returned exactly once.
    def create_webhook(idempotency_key: nil, **opts)
      request("POST", "/v1/webhooks", opts, idempotency_key: idempotency_key)
    end

    # GET /v1/webhooks
    def list_webhooks
      request("GET", "/v1/webhooks")
    end

    # DELETE /v1/webhooks/{id}
    def delete_webhook(id)
      request("DELETE", "/v1/webhooks/#{esc(id)}")
    end

    # POST /v1/webhooks/{id}/rotate-secret (new secret returned once).
    def rotate_webhook_secret(id)
      request("POST", "/v1/webhooks/#{esc(id)}/rotate-secret", {})
    end

    # POST /v1/webhooks/{id}/enable
    def enable_webhook(id)
      request("POST", "/v1/webhooks/#{esc(id)}/enable", {})
    end

    # POST /v1/webhooks/{id}/replay
    def replay_webhook(id, **opts)
      request("POST", "/v1/webhooks/#{esc(id)}/replay", opts)
    end

    # POST /v1/webhooks/process — drain pending deliveries now.
    def process_webhooks
      request("POST", "/v1/webhooks/process", {})
    end

    # GET /v1/webhooks/dead-letter — exhausted deliveries (the DLQ).
    def list_dead_letter
      request("GET", "/v1/webhooks/dead-letter")
    end

    # POST /v1/webhooks/dead-letter/{id}/replay — replay ONE delivery.
    def replay_dead_letter(delivery_id)
      request("POST", "/v1/webhooks/dead-letter/#{esc(delivery_id)}/replay", {})
    end

    # POST /v1/migrations — migration from an EXPORT payload (dry-run by
    # default; commit with dry_run: false).
    def migrate(idempotency_key: nil, **opts)
      request("POST", "/v1/migrations", opts, idempotency_key: idempotency_key)
    end

    # GET /v1/compare/cost — pre-signup cost simulator (public).
    def compare_cost(inboxes:, sends_per_month:, receives_per_month:, verification_jobs_per_month:)
      request("GET", "/v1/compare/cost", nil, params: {
                inboxes: inboxes, sends_per_month: sends_per_month,
                receives_per_month: receives_per_month,
                verification_jobs_per_month: verification_jobs_per_month
              })
    end

    # GET /v1/usage/sponsor-report — the sponsor artefact.
    def sponsor_report(**params)
      request("GET", "/v1/usage/sponsor-report", nil, params: params)
    end

    # -- generic escape hatch ------------------------------------------------

    # Raw request covering every registry route (domains, segments,
    # templates, events, analytics, Slack, ...):
    #
    #   wm.request("GET", "/v1/capabilities")
    #   wm.request("POST", "/v1/inboxes", { label: "x" }, idempotency_key: "k-1")
    def request(method, path, body = nil, params: nil, idempotency_key: nil,
                read_timeout: nil)
      uri = build_uri(path, params)
      http_request = build_http_request(method, uri, body, idempotency_key)
      response = perform(uri, http_request, read_timeout)
      handle_response(method, path, response)
    end

    private

    def mark(inbox_id, at)
      return if inbox_id.nil? || at.nil?

      @marks_lock.synchronize do
        @marks.clear if @marks.size >= 10_000
        @marks[inbox_id] = at
      end
    end

    def secure_base?(raw)
      uri = URI.parse(raw)
      local = ["localhost", "127.0.0.1", "[::1]"].include?(uri.host)
      !uri.host.nil? && (uri.scheme == "https" || (uri.scheme == "http" && local))
    rescue URI::InvalidURIError
      false
    end

    def monotonic
      Process.clock_gettime(Process::CLOCK_MONOTONIC)
    end

    # Escape one path segment.
    def esc(value)
      URI.encode_www_form_component(value.to_s).gsub("+", "%20")
    end

    def build_uri(path, params)
      uri = URI.parse(@base_url + path)
      clean = {}
      (params || {}).each_pair do |key, value|
        next if value.nil?

        clean[key.to_s] = value.is_a?(TrueClass) || value.is_a?(FalseClass) ? value.to_s : value
      end
      uri.query = URI.encode_www_form(clean) unless clean.empty?
      uri
    end

    def build_http_request(method, uri, body, idempotency_key)
      klass = Net::HTTP.const_get(method.to_s.capitalize)
      http_request = klass.new(uri)
      http_request["Authorization"] = "Bearer #{@api_key}"
      http_request["Accept"] = "application/json"
      http_request["User-Agent"] = "arrivamail-ruby/#{VERSION}"
      http_request["Idempotency-Key"] = idempotency_key if idempotency_key
      unless body.nil?
        http_request["Content-Type"] = "application/json"
        http_request.body = JSON.generate(body)
      end
      http_request
    end

    def perform(uri, http_request, read_timeout)
      http = Net::HTTP.new(uri.host, uri.port)
      http.use_ssl = uri.scheme == "https"
      http.open_timeout = @timeout
      http.read_timeout = read_timeout || @timeout
      http.start do |session|
        session.request(http_request)
      end
    rescue Timeout::Error, SocketError, SystemCallError, IOError,
           Net::HTTPBadResponse, Net::HTTPHeaderSyntaxError,
           Net::ProtocolError, OpenSSL::SSL::SSLError, EOFError => e
      raise Error.new(
        "ArrivaMail: request to #{uri.path} failed: #{e.message}",
        code: "network_error",
        next_action: "Check base_url / network and retry."
      )
    end

    def handle_response(method, path, response)
      raw = response.body.to_s
      data = nil
      begin
        data = JSON.parse(raw) unless raw.empty?
      rescue JSON::ParserError
        data = nil
      end
      status = response.code.to_i
      return data if status >= 200 && status < 300

      err = data.is_a?(Hash) && data["error"].is_a?(Hash) ? data["error"] : {}
      raise Error.new(
        err["message"] || "ArrivaMail: HTTP #{status} on #{method} #{path}",
        status: status,
        code: err["code"] || "http_#{status}",
        next_action: err["next_action"],
        request_id: err["request_id"],
        details: err["details"]
      )
    end
  end
end
