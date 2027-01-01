"""ArrivaMail Python client — standard library only (urllib).

    from arrivamail import ArrivaMail, ArrivaMailError
    wm = ArrivaMail(api_key=os.environ["ARRIVAMAIL_API_KEY"])
    inbox = wm.create_inbox()                                   # call 1
    # … use inbox["address"] in a third-party signup …
    result = wm.wait_for(inbox["id"], for_="code")              # call 2
    print(result["code"])

Every method mirrors one REST route (see app/openapi.json). API errors raise
ArrivaMailError carrying the server's typed error shape:
{"error": {"code", "message", "next_action", "request_id"}}.
"""
from __future__ import annotations

import http.client
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

__all__ = ["ArrivaMail", "ArrivaMailError"]
__version__ = "0.2.4"


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """The API never redirects. urllib would copy the Authorization header
    to whatever host a redirect names, so a 3xx is an error here."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_open = urllib.request.build_opener(_NoRedirect).open


def _check_base(url):
    u = urllib.parse.urlsplit(url)
    local = u.hostname in ("localhost", "127.0.0.1", "::1")
    if not (u.hostname and (u.scheme == "https" or (u.scheme == "http" and local))):
        raise ArrivaMailError(
            "ArrivaMail: base_url must use https (plain http is accepted only "
            "for localhost), so an API key is never sent unencrypted.",
            code="insecure_base_url",
            next_action="Use https://api.arrivamail.com.")
    return url


class ArrivaMailError(Exception):
    """Typed API error: .code, .next_action, .status, .request_id."""

    def __init__(self, message, code="network_error", status=0, next_action=None,
                 request_id=None, details=None):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status
        self.next_action = next_action
        self.nextAction = next_action  # camelCase alias, matching the JS SDK
        self.request_id = request_id
        self.requestId = request_id
        self.details = details


def _q(value):
    return urllib.parse.quote(str(value), safe='')


def _qs(params):
    clean = {k: v for k, v in params.items() if v is not None}
    return ("?" + urllib.parse.urlencode(clean)) if clean else ""


class ArrivaMail:
    def __init__(self, api_key=None, base_url=None, timeout=130):
        # Zero-config (onboarding lane): the ONLY required input is the
        # key, taken from the argument or ARRIVAMAIL_API_KEY; the base
        # URL defaults to the production host (ARRIVAMAIL_BASE_URL
        # overrides for local development).
        api_key = api_key or os.environ.get("ARRIVAMAIL_API_KEY")
        base_url = base_url or os.environ.get("ARRIVAMAIL_BASE_URL") or "https://api.arrivamail.com"
        if not api_key:
            raise ArrivaMailError(
                "ArrivaMail: api_key is required (ak_live_… / ak_test_… key, "
                "inbox token, or the bootstrap secret).",
                code="missing_api_key",
                next_action="Pass api_key=… or set ARRIVAMAIL_API_KEY.")
        self.api_key = api_key
        self.base_url = _check_base(base_url.rstrip("/"))
        self.timeout = timeout
        # Per inbox created by this client: the instant after which mail is
        # new. Starts at the inbox's creation and moves to each message a
        # wait returns, so a code that lands before the wait begins is never
        # missed and a code already returned is never returned twice.
        self._marks = {}

    def _mark(self, inbox_id, at):
        if inbox_id and at:
            if len(self._marks) >= 10000:
                self._marks.clear()
            self._marks[inbox_id] = at

    # -- transport ---------------------------------------------------------
    def _request(self, method, path, body=None, idempotency_key=None,
                 api_key=None, no_auth=False):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base_url + path, data=data, method=method)
        req.add_header("User-Agent", f"arrivamail-python/{__version__}")
        if not no_auth:
            req.add_header("Authorization", f"Bearer {api_key or self.api_key}")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        if idempotency_key:
            req.add_header("Idempotency-Key", idempotency_key)
        try:
            with _open(req, timeout=self.timeout) as res:
                raw = res.read().decode("utf-8")
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                err = (json.loads(raw) or {}).get("error", {})
            except ValueError:
                err = {}
            raise ArrivaMailError(
                err.get("message") or f"ArrivaMail: HTTP {e.code} on {method} {path}",
                code=err.get("code") or f"http_{e.code}", status=e.code,
                next_action=err.get("next_action"), request_id=err.get("request_id"),
                details=err.get("details")) from None
        except (urllib.error.URLError, OSError, http.client.HTTPException) as e:
            raise ArrivaMailError(
                f"ArrivaMail: request to {path} failed: {getattr(e, 'reason', None) or e}",
                code="network_error",
                next_action="Check base_url / network and retry.") from None

    # -- provisioning (step 0 of the golden path) ---------------------------
    @classmethod
    def provision(cls, base_url=None, name=None):
        """POST /v1/sandbox/provision — NO credential, NO human. Mints a
        fenced sandbox-live account + API key in one call (inbox #1
        pre-created; claim_url for the human sponsor in the response).
        Classmethod because it runs BEFORE any key exists:

            prov = ArrivaMail.provision()
            wm = ArrivaMail(api_key=prov["api_key"])
        """
        base = (base_url or os.environ.get("ARRIVAMAIL_BASE_URL")
                or "https://api.arrivamail.com").rstrip("/")
        _check_base(base)
        data = json.dumps({"name": name} if name else {}).encode()
        req = urllib.request.Request(base + "/v1/sandbox/provision",
                                     data=data, method="POST")
        req.add_header("Content-Type", "application/json")
        try:
            with _open(req, timeout=30) as res:
                return json.loads(res.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                err = (json.loads(raw) or {}).get("error", {})
            except ValueError:
                err = {}
            raise ArrivaMailError(
                err.get("message") or f"ArrivaMail: HTTP {e.code} on POST /v1/sandbox/provision",
                code=err.get("code") or f"http_{e.code}", status=e.code,
                next_action=err.get("next_action"),
                request_id=err.get("request_id"),
                details=err.get("details")) from None
        except (urllib.error.URLError, OSError, http.client.HTTPException) as e:
            raise ArrivaMailError(
                f"ArrivaMail: provision request failed: {getattr(e, 'reason', None) or e}",
                code="network_error",
                next_action="Check base_url / network and retry.") from None

    def provision_sandbox(self, **opts):
        """Instance twin of ArrivaMail.provision() (the route ignores auth)."""
        return self._request("POST", "/v1/sandbox/provision", opts, no_auth=True)

    # -- inboxes -----------------------------------------------------------
    def create_inbox(self, idempotency_key=None, **opts):
        """POST /v1/inboxes -> {id, address, inbox_token, expires_at, ...}"""
        inbox = self._request("POST", "/v1/inboxes", opts,
                              idempotency_key=idempotency_key)
        if inbox:
            self._mark(inbox.get("id"), inbox.get("created_at"))
        return inbox

    def list_inboxes(self):
        """GET /v1/inboxes -> {data: [inbox...], next_cursor}"""
        return self._request("GET", "/v1/inboxes")

    def get_inbox(self, inbox_id):
        return self._request("GET", f"/v1/inboxes/{urllib.parse.quote(inbox_id, safe='')}")

    def delete_inbox(self, inbox_id):
        return self._request("DELETE", f"/v1/inboxes/{urllib.parse.quote(inbox_id, safe='')}")

    # -- messages ----------------------------------------------------------
    def list_messages(self, inbox_id, direction=None, unread=None, label=None,
                      from_contains=None, subject_contains=None, q=None,
                      limit=None, include_held=None):
        return self._request("GET", f"/v1/inboxes/{urllib.parse.quote(inbox_id, safe='')}/messages" + _qs({
            "direction": direction, "unread": unread, "label": label,
            "from_contains": from_contains, "subject_contains": subject_contains,
            "q": q, "limit": limit, "include_held": include_held}))

    def get_message(self, message_id, mark_read=None):
        return self._request("GET", f"/v1/messages/{urllib.parse.quote(message_id, safe='')}" + _qs({
            "mark_read": "false" if mark_read is False else None}))

    def wait_for(self, inbox_id, for_="message", timeout=60, from_contains=None,
                 subject_contains=None, since=None, **kwargs):
        """Block for a matching inbound message.

        The server holds each call <=120s; this loops (advancing via the
        returned cursor / the `since` window) until the total `timeout`
        (seconds, default 60) elapses. A timeout is a RESULT, never an
        error: {"status": "timeout", "cursor": ...} — resume with
        since=cursor. `for` is accepted as a keyword alias for `for_`.
        """
        if "for" in kwargs:
            for_ = kwargs.pop("for")
        if kwargs:
            raise TypeError(f"wait_for: unexpected arguments {sorted(kwargs)}")
        if not inbox_id:
            raise ArrivaMailError("wait_for: inbox_id is required.",
                                 code="validation_failed",
                                 next_action="Pass the id returned by create_inbox().")
        deadline = time.monotonic() + max(1, timeout)
        cursor = since or self._marks.get(inbox_id)
        last = None
        while True:
            remaining = max(1, int(deadline - time.monotonic() + 0.999))
            hold = min(120, remaining)
            result = self._request("GET", f"/v1/inboxes/{urllib.parse.quote(inbox_id, safe='')}/wait" + _qs({
                "for": for_, "timeout": hold, "since": cursor,
                "from_contains": from_contains,
                "subject_contains": subject_contains}))
            if result and result.get("status") == "matched":
                if inbox_id in self._marks:
                    self._mark(inbox_id, (result.get("message") or {}).get("received_at"))
                return result
            last = result
            if result and result.get("cursor"):
                cursor = result["cursor"]
            if time.monotonic() >= deadline:
                return last or {"status": "timeout", "waited_ms": int(timeout * 1000),
                                "for": for_, "cursor": cursor}
            # If the server answered early, pause before asking again.
            time.sleep(min(1.0, max(0.0, deadline - time.monotonic())))

    def send(self, to=None, subject=None, text=None, html=None,
             from_inbox_id=None, from_address=None, idempotency_key=None,
             **extra):
        """POST /v1/messages/send. `to` is one address (str) or a list of
        1-10 addresses; a bare string is normalised to a one-element
        list here, and the server accepts either form. Extra keys (cc,
        bcc, tags, labels, send_at) pass through verbatim.

        NOTE (approval guardrail): a send to a first-time REAL recipient
        may return {"status": "pending_approval", "approval_id": ...}
        instead of delivering — approval is a human/operator decision
        and an agent key can never approve its own sends. Sends to
        simulation recipients (@sim.arrivamail.test) never park."""
        if isinstance(to, str):
            to = [to]
        body = {**extra}
        if from_inbox_id:
            body["from_inbox_id"] = from_inbox_id
        if from_address:
            body["from"] = from_address
        if to is not None:
            body["to"] = to
        if subject is not None:
            body["subject"] = subject
        if text is not None:
            body["text"] = text
        if html is not None:
            body["html"] = html
        return self._request("POST", "/v1/messages/send", body,
                             idempotency_key=idempotency_key)

    def reply(self, message_id, text=None, html=None, reply_all=None,
              idempotency_key=None):
        body = {}
        if text is not None:
            body["text"] = text
        if html is not None:
            body["html"] = html
        if reply_all:
            body["reply_all"] = True
        return self._request("POST", f"/v1/messages/{urllib.parse.quote(message_id, safe='')}/reply", body,
                             idempotency_key=idempotency_key)

    # -- sandbox (test keys + sandbox accounts, own inboxes) ---------------
    def simulate(self, inbox_id, scenario="code", idempotency_key=None, **opts):
        """POST /v1/sandbox/inboxes/{id}/simulate — THE documented
        test-arrival path. Scenario "code" yields the deterministic code
        042069 unless code=… overrides it.

        Who may call it: a test credential (ak_test_… / itok_test_…),
        OR a sandbox account's key — including the ak_live_… key minted
        by ArrivaMail.provision() — on inboxes that account owns. No
        test key and no claim are needed in the sandbox; simulation is
        what the sandbox is for. Claimed/operator accounts get
        404 sandbox_only (their rehearsal surface is a test key)."""
        return self._request("POST", f"/v1/sandbox/inboxes/{urllib.parse.quote(inbox_id, safe='')}/simulate",
                             {"scenario": scenario, **opts},
                             idempotency_key=idempotency_key)

    # -- verification jobs ----------------------------------------------------
    def verification_job(self, idempotency_key=None, **opts):
        """POST /v1/jobs/verification — the one-call verification job.
        With timeout_s (and/or trigger={"send": {...}}) the call runs the
        whole job (provision/reuse inbox -> optional trigger -> wait ->
        freshness check) and returns {status, result: {code|link},
        cost_usd, billed, ...}. $0.01 ONLY on completion; timeouts and
        refusals are free, and billed is True only when a positive
        amount was charged. Without timeout_s/trigger it creates a
        "waiting" job to poll with check_verification_job()/get_job().

        trigger={"send": {...}} makes the job itself send one email from
        the job's inbox before waiting; the inner object takes the same
        fields as send() (to, subject, text, html). If the trigger send
        is refused (e.g. parked for approval), the job ends
        {"status": "refused", "refusal_reason": "trigger_..."} at $0 —
        start a new job once the blocker clears."""
        return self._request("POST", "/v1/jobs/verification", opts,
                             idempotency_key=idempotency_key)

    # Alias matching the other SDKs' create-named form.
    def create_verification_job(self, **kw):
        return self.verification_job(**kw)

    def check_verification_job(self, job_id, idempotency_key=None):
        """POST /v1/jobs/verification/{id}/check — one scan of a waiting job."""
        return self._request("POST", f"/v1/jobs/verification/{_q(job_id)}/check", {},
                             idempotency_key=idempotency_key)

    def get_job(self, job_id):
        """GET /v1/jobs/{id} — poll a job's current state."""
        return self._request("GET", f"/v1/jobs/{_q(job_id)}")

    def list_jobs(self):
        """GET /v1/jobs — list this account's jobs."""
        return self._request("GET", "/v1/jobs")

    def resume_verification_job(self, job_id, timeout_s=300):
        """Resume a job: "waiting" -> one check; "timeout" -> re-run as a
        fresh job on the same inbox with the same matchers (timeouts are
        never charged, so resuming costs nothing until it completes);
        completed/refused are terminal and returned as-is."""
        job = self.get_job(job_id)
        if job.get("status") == "waiting":
            return self.check_verification_job(job_id)
        if job.get("status") == "timeout":
            body = {"inbox_id": job["inbox_id"], "timeout_s": timeout_s}
            if job.get("from_contains"):
                body["from_contains"] = job["from_contains"]
            if job.get("subject_contains"):
                body["subject_contains"] = job["subject_contains"]
            return self.verification_job(**body)
        return job

    # -- claim (the human sponsor's surface) -------------------------------------
    def claim_account(self, **opts):
        """POST /v1/account/claim — claim THIS account (operator keys).
        A self-provisioned sandbox key can never claim itself; that path
        is claim_start/claim_confirm with the provision claim token."""
        return self._request("POST", "/v1/account/claim", opts)

    def claim_start(self, token, email, account_name=None):
        """POST /v1/claim/{token}/start — sponsor email -> 6-digit code is
        emailed to it. No credential (the token is the credential)."""
        body = {"email": email}
        if account_name:
            body["account_name"] = account_name
        return self._request("POST", f"/v1/claim/{_q(token)}/start", body,
                             no_auth=True)

    def claim_confirm(self, token, code):
        """POST /v1/claim/{token}/confirm — code -> claimed + sponsor session."""
        return self._request("POST", f"/v1/claim/{_q(token)}/confirm",
                             {"code": code}, no_auth=True)

    def claim_signin(self, email):
        """POST /v1/claim/signin — magic-link re-entry (enumeration-safe)."""
        return self._request("POST", "/v1/claim/signin", {"email": email},
                             no_auth=True)

    def claim_signin_confirm(self, email, code):
        """POST /v1/claim/signin/confirm — code -> sponsor session."""
        return self._request("POST", "/v1/claim/signin/confirm",
                             {"email": email, "code": code}, no_auth=True)

    def claim_session(self, session):
        """GET /v1/claim/session — sponsor-session view (NOT an API key)."""
        return self._request("GET", "/v1/claim/session", api_key=session)

    def claim_domains(self, session):
        """GET /v1/claim/domains — domains with per-record DNS status."""
        return self._request("GET", "/v1/claim/domains", api_key=session)

    def claim_add_domain(self, session, domain):
        """POST /v1/claim/domains — guided domain setup (sponsor session)."""
        return self._request("POST", "/v1/claim/domains", {"domain": domain},
                             api_key=session)

    def claim_verify_domain(self, session, domain_id):
        """POST /v1/claim/domains/{id}/verify — real per-record DNS check."""
        return self._request("POST", f"/v1/claim/domains/{_q(domain_id)}/verify",
                             {}, api_key=session)

    # -- migrations + cost simulator ------------------------------------------------
    def migrate(self, idempotency_key=None, **opts):
        """POST /v1/migrations — agent-run migration from an EXPORT payload
        (dry-run by default; dry_run=False commits, suppressions first).
        A source_key field is refused outright by the server."""
        return self._request("POST", "/v1/migrations", opts,
                             idempotency_key=idempotency_key)

    def compare_cost(self, inboxes=None, sends_per_month=None,
                     receives_per_month=None, verification_jobs_per_month=None,
                     **aliases):
        """GET /v1/compare/cost — pre-signup cost simulator (public; prices
        the workload on ArrivaMail, Resend and AgentMail, cheapest named)."""
        params = {
            "inboxes": inboxes if inboxes is not None else aliases.get("inboxes"),
            "sends_per_month": sends_per_month if sends_per_month is not None else aliases.get("sends"),
            "receives_per_month": receives_per_month if receives_per_month is not None else aliases.get("receives"),
            "verification_jobs_per_month": verification_jobs_per_month if verification_jobs_per_month is not None else aliases.get("jobs"),
        }
        return self._request("GET", "/v1/compare/cost" + _qs(params), no_auth=True)

    def compare_cost_post(self, **workload):
        """POST /v1/compare/cost — POST twin (workload as JSON fields)."""
        return self._request("POST", "/v1/compare/cost", workload, no_auth=True)

    # -- account / discovery --------------------------------------------------
    def usage(self):
        """GET /v1/me/usage -> {account_id, usage, counts, caps, ...}"""
        return self._request("GET", "/v1/me/usage")

    def search(self, q=None, inbox_id=None, from_=None, since=None,
               label=None, limit=None, **kwargs):
        if isinstance(q, dict):
            kwargs = {**q, **kwargs}
            q = kwargs.pop("q", None)
        if "from" in kwargs:
            from_ = kwargs.pop("from")
        return self._request("GET", "/v1/search/messages" + _qs({
            "q": q, "inbox_id": inbox_id, "from": from_, "since": since,
            "label": label, "limit": limit}))

# -- generic escape hatch ----------------------------------------------
    def request(self, method, path, body=None, idempotency_key=None):
        """Raw request covering every registry route (domains, segments,
        templates, events, analytics, Slack, ...)."""
        return self._request(method, path, body,
                             idempotency_key=idempotency_key)

    # -- accounts / usage artefacts ------------------------------------------------
    def create_account(self, idempotency_key=None, **opts):
        """POST /v1/accounts — operator (bootstrap) provisioning."""
        return self._request("POST", "/v1/accounts", opts,
                             idempotency_key=idempotency_key)
    def usage_jobs(self):
        """GET /v1/usage/jobs — per-job pricing rollup."""
        return self._request("GET", "/v1/usage/jobs")
    def sponsor_report(self, period=None):
        """GET /v1/usage/sponsor-report — the sponsor artefact (JSON):
        {account_id, generated_at, period, totals {events, sends,
        receives, verification_completed, cost_usd}, per_job, by_type
        (incl. success_rate and cost_per_completed_usd), roi_summary}.
        `period` is optional (server default "all"). This is the report
        to hand your human sponsor; usage_jobs() is the per-job rollup
        and usage() the raw counts/caps view."""
        return self._request("GET", "/v1/usage/sponsor-report" + _qs({"period": period}))
    def get_message_record(self, message_id):
        """GET /v1/messages/{id}/record — hash-chained Arrival Record."""
        return self._request("GET", f"/v1/messages/{_q(message_id)}/record")

    # -- inboxes (extended) --------------------------------------------------
    def create_inboxes_batch(self, idempotency_key=None, **opts):
        return self._request("POST", "/v1/inboxes/batch", opts,
                             idempotency_key=idempotency_key)
    def update_inbox(self, inbox_id, **opts):
        return self._request("PATCH", f"/v1/inboxes/{_q(inbox_id)}", opts)
    def rotate_inbox_token(self, inbox_id):
        return self._request("POST", f"/v1/inboxes/{_q(inbox_id)}/rotate-token", {})
    def label_inbox(self, inbox_id, label):
        return self._request("POST", f"/v1/inboxes/{_q(inbox_id)}/labels", {"label": label})
    def set_approval_policy(self, inbox_id, mode):
        return self._request("PATCH", f"/v1/inboxes/{_q(inbox_id)}/approval-policy", {"mode": mode})
    def list_shared_domains(self):
        return self._request("GET", "/v1/domains/shared")

    # -- messages (extended) ---------------------------------------------------
    def mark_read(self, message_id):
        return self._request("POST", f"/v1/messages/{_q(message_id)}/mark-read", {})
    def delete_message(self, message_id):
        return self._request("DELETE", f"/v1/messages/{_q(message_id)}")
    def forward(self, message_id, **opts):
        return self._request("POST", f"/v1/messages/{_q(message_id)}/forward", opts)
    def re_extract(self, message_id):
        return self._request("POST", f"/v1/messages/{_q(message_id)}/re-extract", {})
    def wait_for_code(self, inbox_id, **kw):
        return self.wait_for(inbox_id, for_="code", **kw)
    def wait_for_link(self, inbox_id, **kw):
        return self.wait_for(inbox_id, for_="link", **kw)
    def wait_for_message(self, inbox_id, **kw):
        return self.wait_for(inbox_id, for_="message", **kw)
    def batch_send(self, messages=None, idempotency_key=None, **opts):
        body = {"messages": messages} if messages is not None else opts
        return self._request("POST", "/v1/messages/batch", body,
                             idempotency_key=idempotency_key)
    def get_batch(self, batch_id):
        return self._request("GET", f"/v1/batches/{_q(batch_id)}")
    def schedule(self, idempotency_key=None, **opts):
        return self._request("POST", "/v1/messages/schedule", opts,
                             idempotency_key=idempotency_key)
    def list_scheduled(self, inbox_id=None):
        return self._request("GET", "/v1/scheduled" + _qs({"inbox_id": inbox_id}))
    def cancel_scheduled(self, scheduled_id):
        return self._request("DELETE", f"/v1/scheduled/{_q(scheduled_id)}")

    # -- threads -----------------------------------------------------------------
    def list_threads(self, inbox_id=None):
        return self._request("GET", "/v1/threads" + _qs({"inbox_id": inbox_id}))
    def list_inbox_threads(self, inbox_id):
        return self._request("GET", f"/v1/inboxes/{_q(inbox_id)}/threads")
    def get_thread_state(self, thread_id):
        return self._request("GET", f"/v1/threads/{_q(thread_id)}")
    def mark_thread_read(self, thread_id):
        return self._request("POST", f"/v1/threads/{_q(thread_id)}/mark-read", {})

    # -- labels & rules -------------------------------------------------------------
    def create_label(self, **opts):
        return self._request("POST", "/v1/labels", opts)
    def list_labels(self):
        return self._request("GET", "/v1/labels")
    def update_label(self, label_id, **opts):
        return self._request("PATCH", f"/v1/labels/{_q(label_id)}", opts)
    def delete_label(self, label_id):
        return self._request("DELETE", f"/v1/labels/{_q(label_id)}")
    def label_message(self, message_id, label):
        return self._request("POST", f"/v1/messages/{_q(message_id)}/labels", {"label": label})
    def unlabel_message(self, message_id, label_id):
        return self._request("DELETE", f"/v1/messages/{_q(message_id)}/labels/{_q(label_id)}")
    def create_rule(self, **opts):
        return self._request("POST", "/v1/rules", opts)
    def create_inbox_rule(self, inbox_id, **opts):
        return self._request("POST", f"/v1/inboxes/{_q(inbox_id)}/rules", opts)
    def list_rules(self):
        return self._request("GET", "/v1/rules")
    def list_inbox_rules(self, inbox_id):
        return self._request("GET", f"/v1/inboxes/{_q(inbox_id)}/rules")
    def update_rule(self, rule_id, **opts):
        return self._request("PATCH", f"/v1/rules/{_q(rule_id)}", opts)
    def delete_rule(self, rule_id):
        return self._request("DELETE", f"/v1/rules/{_q(rule_id)}")
    def test_rule(self, rule_id, **opts):
        return self._request("POST", f"/v1/rules/{_q(rule_id)}/test", opts)

    # -- drafts ------------------------------------------------------------------------
    def create_draft(self, inbox_id=None, **opts):
        if inbox_id:
            return self._request("POST", f"/v1/inboxes/{_q(inbox_id)}/drafts", opts)
        return self._request("POST", "/v1/drafts", opts)
    def list_drafts(self, inbox_id=None):
        if inbox_id:
            return self._request("GET", f"/v1/inboxes/{_q(inbox_id)}/drafts")
        return self._request("GET", "/v1/drafts")
    def update_draft(self, draft_id, **opts):
        return self._request("PATCH", f"/v1/drafts/{_q(draft_id)}", opts)
    def delete_draft(self, draft_id):
        return self._request("DELETE", f"/v1/drafts/{_q(draft_id)}")
    def send_draft(self, draft_id):
        return self._request("POST", f"/v1/drafts/{_q(draft_id)}/send", {})

    # -- pods -----------------------------------------------------------------------------
    def create_pod(self, **opts):
        return self._request("POST", "/v1/pods", opts)
    def list_pods(self):
        return self._request("GET", "/v1/pods")
    def get_pod(self, pod_id):
        return self._request("GET", f"/v1/pods/{_q(pod_id)}")
    def update_pod(self, pod_id, **opts):
        return self._request("PATCH", f"/v1/pods/{_q(pod_id)}", opts)
    def delete_pod(self, pod_id):
        return self._request("DELETE", f"/v1/pods/{_q(pod_id)}")
    def add_pod_inbox(self, pod_id, **opts):
        return self._request("POST", f"/v1/pods/{_q(pod_id)}/inboxes", opts)
    def add_pod_member(self, pod_id, **opts):
        return self._request("POST", f"/v1/pods/{_q(pod_id)}/members", opts)

    # -- approvals ---------------------------------------------------------------------------
    def list_approvals(self, status=None):
        return self._request("GET", "/v1/approvals" + _qs({"status": status}))
    def get_approval(self, approval_id):
        return self._request("GET", f"/v1/approvals/{_q(approval_id)}")
    def approve(self, approval_id, **opts):
        return self._request("POST", f"/v1/approvals/{_q(approval_id)}/approve", opts)
    def deny(self, approval_id, **opts):
        return self._request("POST", f"/v1/approvals/{_q(approval_id)}/deny", opts)
    def reject_approval(self, approval_id, **opts):
        return self._request("POST", f"/v1/approvals/{_q(approval_id)}/reject", opts)

    # -- contacts --------------------------------------------------------------------------------
    def create_contact(self, **opts):
        return self._request("POST", "/v1/contacts", opts)
    def list_contacts(self):
        return self._request("GET", "/v1/contacts")
    def get_contact(self, contact_id):
        return self._request("GET", f"/v1/contacts/{_q(contact_id)}")
    def update_contact(self, contact_id, **opts):
        return self._request("PATCH", f"/v1/contacts/{_q(contact_id)}", opts)
    def delete_contact(self, contact_id):
        return self._request("DELETE", f"/v1/contacts/{_q(contact_id)}")
    def import_contacts(self, **opts):
        return self._request("POST", "/v1/contacts/import", opts)

    # -- preflight / account ------------------------------------------------------------------------
    def preflight(self, **opts):
        return self._request("POST", "/v1/preflight", opts)
    def me(self):
        return self._request("GET", "/v1/me")
    def usage_summary(self):
        return self._request("GET", "/v1/usage")
    def usage_events(self, **opts):
        return self._request("GET", "/v1/usage/events" + _qs(opts))
    def update_guardrails(self, **opts):
        return self._request("PATCH", "/v1/guardrails", opts)
    def list_suppressions(self):
        return self._request("GET", "/v1/suppressions")
    def delete_suppression(self, address):
        return self._request("DELETE", f"/v1/suppressions/{_q(address)}")
    def list_allowlist(self):
        return self._request("GET", "/v1/allowlists")
    def add_allowlist(self, pattern=None, propose=None, **opts):
        """POST /v1/allowlists — allowlist a recipient pattern.

        `pattern` (an email address or a domain) is REQUIRED; the server
        rejects a missing pattern. Direct adds need the approvals:manage
        scope (human/operator keys only); an agent key should pass
        propose=True, which submits the pattern for operator approval
        instead of failing with 403 forbidden_scope."""
        body = {**opts}
        if pattern is not None:
            body["pattern"] = pattern
        if propose is not None:
            body["propose"] = propose
        return self._request("POST", "/v1/allowlists", body)
    def delete_allowlist(self, entry_id):
        return self._request("DELETE", f"/v1/allowlists/{_q(entry_id)}")

    # -- api keys / webhooks / templates -----------------------------------------------------------------
    def create_api_key(self, idempotency_key=None, **opts):
        return self._request("POST", "/v1/api-keys", opts,
                             idempotency_key=idempotency_key)
    def list_api_keys(self):
        return self._request("GET", "/v1/api-keys")
    def delete_api_key(self, key_id):
        return self._request("DELETE", f"/v1/api-keys/{_q(key_id)}")
    def create_webhook(self, idempotency_key=None, **opts):
        return self._request("POST", "/v1/webhooks", opts,
                             idempotency_key=idempotency_key)
    def list_webhooks(self):
        return self._request("GET", "/v1/webhooks")
    def delete_webhook(self, webhook_id):
        return self._request("DELETE", f"/v1/webhooks/{_q(webhook_id)}")
    def rotate_webhook_secret(self, webhook_id):
        return self._request("POST", f"/v1/webhooks/{_q(webhook_id)}/rotate-secret", {})
    def enable_webhook(self, webhook_id):
        return self._request("POST", f"/v1/webhooks/{_q(webhook_id)}/enable", {})
    def replay_webhook(self, webhook_id, **opts):
        return self._request("POST", f"/v1/webhooks/{_q(webhook_id)}/replay", opts)
    def process_webhooks(self):
        """POST /v1/webhooks/process — drain pending deliveries now."""
        return self._request("POST", "/v1/webhooks/process", {})
    def list_dead_letter(self):
        """GET /v1/webhooks/dead-letter — exhausted deliveries (the DLQ)."""
        return self._request("GET", "/v1/webhooks/dead-letter")
    def replay_dead_letter(self, delivery_id):
        """POST /v1/webhooks/dead-letter/{id}/replay — replay ONE delivery."""
        return self._request("POST", f"/v1/webhooks/dead-letter/{_q(delivery_id)}/replay", {})
    def test_webhook(self, webhook_id, **opts):
        return self._request("POST", f"/v1/sandbox/webhooks/{_q(webhook_id)}/test", opts)
    def create_template(self, **opts):
        return self._request("POST", "/v1/templates", opts)
    def list_templates(self):
        return self._request("GET", "/v1/templates")
    def update_template(self, template_id, **opts):
        return self._request("PATCH", f"/v1/templates/{_q(template_id)}", opts)
    def delete_template(self, template_id):
        return self._request("DELETE", f"/v1/templates/{_q(template_id)}")
    def render_template(self, template_id, **opts):
        return self._request("POST", f"/v1/templates/{_q(template_id)}/render", opts)
    def send_template(self, template_id, **opts):
        return self._request("POST", f"/v1/templates/{_q(template_id)}/send", opts)

    def get_thread(self, thread_id):
        """GET /v1/threads/{id}/messages -> {thread, data: [message...]}"""
        return self._request("GET", f"/v1/threads/{urllib.parse.quote(thread_id, safe='')}/messages")
