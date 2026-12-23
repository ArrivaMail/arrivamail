# frozen_string_literal: true

# ArrivaMail Ruby SDK smoke test — the golden path against a locally booted app.
#
# Boot the app first (FAKE transport locally — no real mail is sent or
# received; every result below is against that FAKE transport):
#
#   cd <server-repo>/app
#   BOOTSTRAP_SECRET=<any-secret> PORT=8799 ARRIVAMAIL_TRANSPORT=fake \
#     npx tsx src/server.ts
#
# Then run this script (env-gated: it skips cleanly without a key):
#
#   ARRIVAMAIL_API_KEY=<that secret> ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799 \
#     ruby examples/smoke.rb
#
# With a test key (ak_test_...) it also runs simulate, and wait_for_code
# must return the deterministic code 042069.

require_relative "../lib/arrivamail"

api_key = ENV["ARRIVAMAIL_API_KEY"]
if api_key.nil? || api_key.empty?
  puts "SKIP: set ARRIVAMAIL_API_KEY (and ARRIVAMAIL_BASE_URL) to run the smoke test."
  exit 0
end

wm = ArrivaMail::Client.new # ARRIVAMAIL_API_KEY / ARRIVAMAIL_BASE_URL from the env

begin
  inbox = wm.create_inbox # call 1 — address is live immediately
  puts "inbox: #{inbox['address']} (#{inbox['id']})"

  test_key = api_key.start_with?("ak_test_")
  if test_key
    wm.simulate(inbox["id"], scenario: "code") # test keys only
    puts "simulated an inbound code message (FAKE transport)"
  end

  # Call 2 — in a real flow, the signup at inbox["address"] happens between
  # create_inbox and this wait.
  result = wm.wait_for_code(inbox["id"], timeout: 30)
  puts "wait result: #{result['status']}"
  if result["status"] == "matched"
    puts "code: #{result['code']}"
    if test_key && result["code"] != "042069"
      warn "FAIL: expected deterministic code 042069, got #{result['code'].inspect}"
      exit 1
    end
  elsif test_key
    warn "FAIL: expected a match under the FAKE transport, got a timeout result."
    exit 1
  end
  puts "SMOKE OK (transport: FAKE when run against the local app)"
rescue ArrivaMail::Error => e
  warn "FAIL: ArrivaMail::Error status=#{e.status} code=#{e.code} " \
       "message=#{e.message.inspect} next_action=#{e.next_action.inspect} " \
       "request_id=#{e.request_id.inspect}"
  exit 1
end
