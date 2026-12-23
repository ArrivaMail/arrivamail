# frozen_string_literal: true

# ArrivaMail Ruby SDK — GOLDEN-PATH smoke (reliability lane, 2026-12-17).
# Verified with Ruby 3.4.1 (ruby-builder toolcache build); the run
# record is in sdk/smoke-transcripts/ruby-2026-12-17.md.
#
# Path exercised, in order: mint a test key through the SDK itself →
# create_inbox → send → simulate → wait_for_code (deterministic
# 042069) → one-call verification_job completing on the same mail.
# Everything runs against a locally booted app on the FAKE transport —
# no real mail moves.
#
# Boot the app first:
#   cd <server-repo>/app
#   PORT=8899 BOOTSTRAP_SECRET=<dev-secret> \
#     ARRIVAMAIL_SHARED_DOMAINS=agents.arrivamail.test,mail.arrivamail.test \
#     npx tsx src/server.ts
#
# Then:
#   ARRIVAMAIL_BASE_URL=http://127.0.0.1:8899 \
#   ARRIVAMAIL_BOOTSTRAP=bootstrap-dev-secret \
#     ruby examples/smoke_golden_path.rb
#
# Exit 0 + "SMOKE PASS" = the whole path worked.

require_relative "../lib/arrivamail"

base = ENV["ARRIVAMAIL_BASE_URL"] || "http://127.0.0.1:8899"
boot = ENV["ARRIVAMAIL_BOOTSTRAP"]
if boot.nil? || boot.empty?
  puts "SKIP: set ARRIVAMAIL_BOOTSTRAP (and ARRIVAMAIL_BASE_URL) to run the golden-path smoke."
  exit 0
end

failures = []
check = lambda do |name, cond, detail = nil|
  puts format("%-28s %s", name, cond ? "ok" : "FAIL#{detail ? ": #{detail}" : ""}")
  failures << name unless cond
end

operator = ArrivaMail::Client.new(api_key: boot, base_url: base)

# 0 — provision-or-key: a fresh test key, minted through the SDK.
key_rec = operator.create_api_key(mode: "test", name: "ruby-golden-path-smoke")
test_key = key_rec["api_key"]
check.call("create_api_key (test)", test_key.is_a?(String) && test_key.start_with?("ak_test_"), key_rec.inspect)

wm = ArrivaMail::Client.new(api_key: test_key, base_url: base)

# 1 — create_inbox: the address is live immediately.
inbox = wm.create_inbox
check.call("create_inbox", inbox["id"] && inbox["address"].to_s.include?("@"), inbox.inspect)

# 2 — send: test mode rides the fake transport (zero SES calls); the
# magic recipient delivered@sim... resolves to a delivered outcome.
sent = wm.send(from_inbox_id: inbox["id"], to: ["delivered@sim.arrivamail.test"],
               subject: "Ruby golden path", text: "hello from the Ruby SDK")
check.call("send", %w[delivered sent].include?(sent["status"]), sent.inspect)

# 3 — simulate: a deterministic inbound code message (test keys only).
sim = wm.simulate(inbox["id"], scenario: "code")
check.call("simulate", !sim.nil?, sim.inspect)

# 4 — wait_for_code: must return the deterministic code 042069.
result = wm.wait_for_code(inbox["id"], timeout: 30)
check.call("wait_for_code matched", result["status"] == "matched", result.inspect)
check.call("wait_for_code code 042069", result["code"] == "042069", result["code"].inspect)

# 5 — verification_job: the one-call job completes on the arrived mail;
# test mode bills $0 and says so.
job = wm.verification_job(inbox_id: inbox["id"], timeout_s: 30)
check.call("verification_job completed", job["status"] == "completed", job.inspect)
check.call("verification_job code", job.dig("result", "code") == "042069", job.dig("result").inspect)
check.call("verification_job test-mode $0", job["cost_usd"] == 0 && job["billed"] == false, job.inspect)

puts failures.empty? ? "SMOKE PASS" : "SMOKE FAIL (#{failures.length}: #{failures.join(", ")})"
exit(failures.empty? ? 0 : 1)
