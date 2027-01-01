# frozen_string_literal: true

require_relative "lib/arrivamail/version"

Gem::Specification.new do |spec|
  spec.name = "arrivamail"
  spec.version = ArrivaMail::VERSION
  spec.authors = ["ArrivaMail"]
  spec.summary = "ArrivaMail for Ruby. Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up."
  spec.description = "Thin, standard-library-only Ruby client for the ArrivaMail " \
                     "API: create inboxes, send and reply, and block on " \
                     "wait_for_code / wait_for_link / wait_for_message with " \
                     "typed errors and Idempotency-Key support."
  spec.email = ["support@arrivamail.com"]
  spec.homepage = "https://arrivamail.com"
  spec.license = "MIT"
  spec.required_ruby_version = ">= 3.0"

  spec.files = Dir["lib/**/*.rb", "README.md", "LICENSE"]
  spec.require_paths = ["lib"]

  spec.metadata = {
    "source_code_uri" => "https://github.com/ArrivaMail/arrivamail",
    "documentation_uri" => "https://arrivamail.com/docs/ruby",
    "changelog_uri" => "https://github.com/ArrivaMail/arrivamail/blob/main/sdk/ruby/CHANGELOG.md",
    "bug_tracker_uri" => "https://github.com/ArrivaMail/arrivamail/issues",
    "rubygems_mfa_required" => "true"
  }
end
