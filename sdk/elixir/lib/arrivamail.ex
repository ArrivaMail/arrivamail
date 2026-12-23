defmodule ArrivaMail.Error do
  @moduledoc """
  A typed ArrivaMail API error: the API's `{error: {code, message,
  next_action}}` shape, carried — never a bare status code.
  """
  defexception [:status, :code, :message, :next_action]

  @type t :: %__MODULE__{
          status: non_neg_integer(),
          code: String.t(),
          message: String.t(),
          next_action: String.t() | nil
        }
end

defmodule ArrivaMail do
  @moduledoc """
  Thin, zero-dependency Elixir client for ArrivaMail — email for AI
  agents. HTTP via `:httpc` (inets), JSON via OTP's built-in `:json`
  (OTP 27+; on older OTPs the client raises a typed error naming the
  requirement rather than failing obscurely).

  Follows the cross-language SDK contract (sdk/SDK_CONTRACT.md): the
  same operations, the same typed errors. Every function returns
  `{:ok, map}` or `{:error, %ArrivaMail.Error{}}`.

      {:ok, inbox} = ArrivaMail.create_inbox(client)
      # use inbox["address"] in a third-party signup, then:
      {:ok, result} = ArrivaMail.wait_for_code(client, inbox)
      result["code"] # already extracted as JSON
  """

  defstruct [:api_key, base_url: "https://api.arrivamail.com", timeout: 140_000]

  @type t :: %__MODULE__{
          api_key: String.t() | nil,
          base_url: String.t(),
          timeout: non_neg_integer()
        }

  @doc """
  Build a client. The key falls back to the ARRIVAMAIL_API_KEY
  environment variable. No key is needed for `provision_sandbox/1`.
  """
  @spec new(keyword() | String.t() | nil) :: t()
  def new(opts \\ nil)

  def new(api_key) when is_binary(api_key), do: %__MODULE__{api_key: api_key}

  def new(opts) when is_list(opts) do
    %__MODULE__{
      api_key: Keyword.get(opts, :api_key, System.get_env("ARRIVAMAIL_API_KEY")),
      base_url:
        Keyword.get(opts, :base_url, "https://api.arrivamail.com")
        |> String.trim_trailing("/"),
      timeout: Keyword.get(opts, :timeout, 140_000)
    }
  end

  def new(nil), do: %__MODULE__{api_key: System.get_env("ARRIVAMAIL_API_KEY")}

  @doc "POST /v1/sandbox/provision — mint a fenced sandbox account + key in one call, no credential."
  @spec provision_sandbox(t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def provision_sandbox(client \\ %__MODULE__{}),
    do: request(client, :post, "/v1/sandbox/provision", %{}, auth: false)

  @doc """
  POST /v1/api-keys — mint an API key (requires a credential carrying
  the keys:manage scope). opts may carry "scopes" (list of scope
  strings), "mode" ("live" or "test" — a test key is an ak_test_… key),
  "name" and "inbox_allowlist". The response carries the raw key once,
  under "api_key".
  """
  @spec create_api_key(t(), map()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def create_api_key(client, opts \\ %{}), do: request(client, :post, "/v1/api-keys", opts)

  @spec list_api_keys(t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def list_api_keys(client), do: request(client, :get, "/v1/api-keys")

  @doc "DELETE /v1/api-keys/{id} — revoke an API key."
  @spec delete_api_key(t(), String.t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def delete_api_key(client, key_id),
    do: request(client, :delete, "/v1/api-keys/#{enc(key_id)}")

  @doc "POST /v1/inboxes — a live receiving inbox, immediately."
  @spec create_inbox(t(), map()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def create_inbox(client, opts \\ %{}), do: request(client, :post, "/v1/inboxes", opts)

  @spec list_inboxes(t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def list_inboxes(client), do: request(client, :get, "/v1/inboxes")

  @spec get_inbox(t(), String.t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def get_inbox(client, inbox_id), do: request(client, :get, "/v1/inboxes/#{enc(inbox_id)}")

  @doc "POST /v1/messages/send — opts carries from_inbox_id (or from), to, subject, text/html, attachments, tags."
  @spec send(t(), map()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def send(client, opts), do: request(client, :post, "/v1/messages/send", opts)

  @doc "POST /v1/messages/{id}/reply — threading is set server-side."
  @spec reply(t(), String.t(), map()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def reply(client, message_id, opts),
    do: request(client, :post, "/v1/messages/#{enc(message_id)}/reply", opts)

  @spec get_message(t(), String.t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def get_message(client, message_id), do: request(client, :get, "/v1/messages/#{enc(message_id)}")

  @doc """
  GET /v1/inboxes/{id}/wait — the blocking server-side wait. A timeout
  returns {:ok, %{"status" => "timeout", "cursor" => …}} (HTTP 200);
  resume with `since: cursor`.
  """
  @spec wait_for(t(), String.t() | map(), keyword()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def wait_for(client, inbox, opts \\ [])

  # Pass the inbox map from create_inbox/2: mail that landed between
  # creating the inbox and starting the wait is then found too.
  def wait_for(client, %{"id" => id} = inbox, opts),
    do: wait_for(client, id, Keyword.put_new(opts, :since, inbox["created_at"]))

  def wait_for(client, inbox_id, opts) when is_binary(inbox_id) do
    query =
      [
        for: Keyword.get(opts, :for, "code"),
        timeout: Keyword.get(opts, :timeout, 120),
        since: Keyword.get(opts, :since),
        from_contains: Keyword.get(opts, :from_contains, Keyword.get(opts, :from)),
        subject_contains: Keyword.get(opts, :subject_contains, Keyword.get(opts, :subject))
      ]
      |> Enum.reject(fn {_k, v} -> is_nil(v) end)
      |> URI.encode_query()

    request(client, :get, "/v1/inboxes/#{enc(inbox_id)}/wait?#{query}")
  end

  @spec wait_for_code(t(), String.t() | map(), keyword()) ::
          {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def wait_for_code(client, inbox, opts \\ []),
    do: wait_for(client, inbox, Keyword.put(opts, :for, "code"))

  @doc "POST /v1/jobs/verification — the one-call verification job: billed $0.01 only on completion."
  @spec verification_job(t(), String.t(), keyword()) ::
          {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def verification_job(client, inbox_id, opts \\ []) do
    body =
      %{"inbox_id" => inbox_id, "timeout_s" => Keyword.get(opts, :timeout_s, 300)}
      |> maybe_put("service", Keyword.get(opts, :service))

    request(client, :post, "/v1/jobs/verification", body)
  end

  @spec get_job(t(), String.t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def get_job(client, job_id), do: request(client, :get, "/v1/jobs/#{enc(job_id)}")

  @doc "POST /v1/sandbox/inboxes/{id}/simulate — deterministic fixture mail (default code 042069)."
  @spec simulate(t(), String.t(), String.t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def simulate(client, inbox_id, scenario \\ "code"),
    do: request(client, :post, "/v1/sandbox/inboxes/#{enc(inbox_id)}/simulate", %{"scenario" => scenario})

  @spec me(t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def me(client), do: request(client, :get, "/v1/me")

  @spec usage(t()) :: {:ok, map()} | {:error, ArrivaMail.Error.t()}
  def usage(client), do: request(client, :get, "/v1/usage")

  # -- transport ------------------------------------------------------

  defp maybe_put(map, _key, nil), do: map
  defp maybe_put(map, key, value), do: Map.put(map, key, value)

  # One path segment, escaped.
  defp enc(segment), do: URI.encode(to_string(segment), &URI.char_unreserved?/1)

  # Refuse to send a key over plain http, except to this machine.
  defp secure_base(base_url) do
    uri = URI.parse(base_url)
    local = uri.host in ["localhost", "127.0.0.1", "::1"]

    if is_binary(uri.host) and (uri.scheme == "https" or (uri.scheme == "http" and local)) do
      :ok
    else
      {:error,
       %ArrivaMail.Error{
         status: 0,
         code: "insecure_base_url",
         message:
           "base_url must use https (plain http is accepted only for localhost), so an API key is never sent unencrypted.",
         next_action: "Use https://api.arrivamail.com."
       }}
    end
  end

  defp request(client, method, path, body \\ nil, opts \\ []) do
    with :ok <- ensure_json(), :ok <- secure_base(client.base_url) do
      url = String.to_charlist(client.base_url <> path)
      headers = auth_headers(client, Keyword.get(opts, :auth, true))
      # The API never redirects; :httpc would copy the Authorization header
      # to the new host, so redirects are off and a 3xx is an error.
      http_opts = [
        timeout: client.timeout,
        connect_timeout: min(client.timeout, 15_000),
        autoredirect: false,
        ssl: [
          verify: :verify_peer,
          cacerts: :public_key.cacerts_get(),
          depth: 4,
          customize_hostname_check: [match_fun: :public_key.pkix_verify_hostname_match_fun(:https)]
        ]
      ]

      req =
        case method do
          :get ->
            {url, headers}

          :delete ->
            {url, headers}

          _ ->
            {url, headers, ~c"application/json",
             :json.encode(body || %{}) |> IO.iodata_to_binary()}
        end

      case :httpc.request(method, req, http_opts, body_format: :binary) do
        {:ok, {{_v, status, _phrase}, _resp_headers, resp_body}} ->
          decoded = decode_body(resp_body)

          if status < 200 or status >= 300 do
            err = decoded["error"] || %{}
            {:error,
             %ArrivaMail.Error{
               status: status,
               code: err["code"] || "http_#{status}",
               message: err["message"] || "ArrivaMail request failed.",
               next_action: err["next_action"]
             }}
          else
            {:ok, decoded}
          end

        {:error, reason} ->
          {:error,
           %ArrivaMail.Error{
             status: 0,
             code: "transport_error",
             message: "HTTP transport failed: #{inspect(reason)}"
           }}
      end
    end
  end

  defp auth_headers(client, true) when is_binary(client.api_key),
    do: [
      {~c"user-agent", ~c"arrivamail-elixir/0.2.0"},
      {~c"authorization", String.to_charlist("Bearer " <> client.api_key)}
    ]

  defp auth_headers(_client, _), do: [{~c"user-agent", ~c"arrivamail-elixir/0.2.0"}]

  defp decode_body(""), do: %{}
  defp decode_body(body) when is_binary(body) do
    case :json.decode(body) do
      %{} = map -> map
      other -> %{"data" => other}
    end
  rescue
    _ -> %{"data" => body}
  end

  defp ensure_json do
    # Idempotent: a script without this app in its supervision tree still works.
    {:ok, _} = Application.ensure_all_started([:inets, :ssl])

    if Code.ensure_loaded?(:json) and function_exported?(:json, :encode, 1) do
      :ok
    else
      {:error,
       %ArrivaMail.Error{
         status: 0,
         code: "otp_json_unavailable",
         message:
           "This client uses OTP's built-in :json module, which requires Erlang/OTP 27 or newer."
       }}
    end
  end
end
