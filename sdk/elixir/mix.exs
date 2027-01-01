defmodule ArrivaMail.MixProject do
  use Mix.Project

  def project do
    [
      app: :arrivamail,
      version: "0.2.0",
      elixir: "~> 1.17",
      start_permanent: false,
      description:
        "ArrivaMail for Elixir. Unlimited email addresses. Send unlimited emails. No daily limit. No monthly ceiling. Free sign-up. Send, receive, reply, wait for a code, campaigns and analytics, for AI agents and businesses. Free: 3,000 emails a month.",
      package: [licenses: ["MIT"], links: %{"Website" => "https://arrivamail.com", "GitHub" => "https://github.com/ArrivaMail/arrivamail"}],
      deps: []
    ]
  end

  def application do
    [extra_applications: [:inets, :ssl, :public_key]]
  end
end
