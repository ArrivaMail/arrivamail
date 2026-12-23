# frozen_string_literal: true

module ArrivaMail
  # Typed API error, parsed from the server's error shape:
  #
  #   { "error" => { "code" => ..., "message" => ..., "next_action" => ...,
  #                  "request_id" => ..., "details" => ... } }
  #
  # Carries +status+, +code+, +message+, +next_action+, +request_id+ and
  # +details+. Network failures surface as code "network_error" (status 0);
  # raw HTTP errors are never raised.
  class Error < StandardError
    attr_reader :status, :code, :next_action, :request_id, :details

    def initialize(message = nil, status: 0, code: "network_error",
                   next_action: nil, request_id: nil, details: nil)
      @status = status
      @code = code
      @next_action = next_action
      @request_id = request_id
      @details = details
      super(message || code)
    end
  end
end
