# frozen_string_literal: true

require_relative "arrivamail/version"
require_relative "arrivamail/error"
require_relative "arrivamail/client"

# ArrivaMail — receive-first email for AI agents.
#
#   wm = ArrivaMail::Client.new(api_key: ENV["ARRIVAMAIL_API_KEY"])
#   inbox = wm.create_inbox
#   result = wm.wait_for_code(inbox["id"])
#
# See sdk/SDK_CONTRACT.md for the shared cross-language contract.
module ArrivaMail
end
