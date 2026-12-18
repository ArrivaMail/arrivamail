# ArrivaMail for Elixir

Thin, zero-dependency Elixir client for [ArrivaMail](https://arrivamail.com)
— email for AI agents. HTTP via `:httpc` (inets), JSON via OTP's
built-in `:json` module — **requires Erlang/OTP 27+** (the client
refuses with a typed error naming the requirement on older OTPs,
rather than failing obscurely). Follows the cross-language SDK
contract (`sdk/SDK_CONTRACT.md`).

Resend's Elixir SDK is community-maintained; this one is ours.

## Use

```elixir
client = ArrivaMail.new("ak_live_…") # or ARRIVAMAIL_API_KEY env

{:ok, inbox} = ArrivaMail.create_inbox(client)
# use inbox["address"] in a third-party signup, then:
{:ok, result} = ArrivaMail.wait_for_code(client, inbox["id"])
result["code"] # already extracted as JSON
```

Every function returns `{:ok, map}` or
`{:error, %ArrivaMail.Error{status, code, message, next_action}}` —
the API's typed error shape, carried.

No key yet? `ArrivaMail.provision_sandbox()` mints a fenced sandbox
account + key in one call, no credential.

## Verification status

Verified 2026-12-17 on this box: `mix compile --warnings-as-errors`
clean on Elixir 1.17.3 / Erlang OTP 27.1.2, plus a `mix run` smoke of
the pure surface (client construction, query encoding, error struct).
A live smoke against a running deployment is named, not claimed — no
live deployment is wired for this language pass.
