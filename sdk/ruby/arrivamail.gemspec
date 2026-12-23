# frozen_string_literal: true

require_relative "lib/arrivamail/version"

Gem::Specification.new do |spec|
  spec.name = "arrivamail"
  spec.version = ArrivaMail::VERSION
  spec.authors = ["ArrivaMail"]
  spec.summary = "Receive-first email for AI agents — Ruby client for ArrivaMail."
  spec.description = "Thin, standard-library-only Ruby client for the ArrivaMail " \
                     "API: create inboxes, send and reply, and block on " \
                     "wait_for_code / wait_for_link / wait_for_message with " \
                     "typed errors and Idempotency-Key support."
  spec.homepage = "https://arrivamail.com"
  spec.license = "MIT"
  spec.required_ruby_version = ">= 3.0"

  spec.files = Dir["lib/**/*.rb", "README.md", "LICENSE"]
  spec.require_paths = ["lib"]

  spec.metadata = {
    "source_code_uri" => "https://github.com/ArrivaMail/arrivamail",
    "rubygems_mfa_required" => "true"
  }
end
