defmodule ArrivaMail.MixProject do
  use Mix.Project

  def project do
    [
      app: :arrivamail,
      version: "0.2.0",
      elixir: "~> 1.17",
      start_permanent: false,
      description:
        "ArrivaMail Elixir client — agent-first email API: create an inbox, wait for the verification code. Zero dependencies: :httpc + OTP's :json.",
      package: [licenses: ["MIT"], links: %{"Website" => "https://arrivamail.com", "GitHub" => "https://github.com/ArrivaMail/arrivamail"}],
      deps: []
    ]
  end

  def application do
    [extra_applications: [:inets, :ssl, :public_key]]
  end
end
