// ArrivaMail C# smoke — golden path against a locally booted app (FAKE transport).
//
// Boot the app first (see ../README.md / sdk/SDK_CONTRACT.md):
//   cd <server-repo>/app
//   BOOTSTRAP_SECRET=<any-secret> PORT=8799 ARRIVAMAIL_TRANSPORT=fake npx tsx src/server.ts
//
// Then:
//   ARRIVAMAIL_API_KEY=<that secret> ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799 \
//     dotnet run --project smoke
//
// Env-gated: without ARRIVAMAIL_API_KEY / ARRIVAMAIL_BASE_URL it prints SKIP and
// exits 0, so it is safe to run in CI with no server. Transport is FAKE locally.
//
// Golden path: createInbox → simulate(inbox, "code") → waitForCode == 042069.

using System.Text.Json;
using ArrivaMail;

var apiKey = Environment.GetEnvironmentVariable("ARRIVAMAIL_API_KEY");
var baseUrl = Environment.GetEnvironmentVariable("ARRIVAMAIL_BASE_URL");
if (string.IsNullOrEmpty(apiKey) || string.IsNullOrEmpty(baseUrl))
{
    Console.WriteLine("SKIP: set ARRIVAMAIL_API_KEY and ARRIVAMAIL_BASE_URL (local app, FAKE transport) to run the smoke.");
    return 0;
}

// Sandbox simulate requires a test key: if the env key is the bootstrap
// secret, mint an ak_test_… key with it first (POST /v1/api-keys {mode:"test"}).
var effectiveKey = apiKey;
if (!effectiveKey.StartsWith("ak_test_", StringComparison.Ordinal))
{
    using var boot = new ArrivaMailClient();
    var minted = await boot.CreateApiKeyAsync(new { mode = "test" });
    effectiveKey = minted.GetProperty("api_key").GetString()!;
    Console.WriteLine("minted test key via bootstrap secret");
}
using var wm = new ArrivaMailClient(new ArrivaMailOptions { ApiKey = effectiveKey, BaseUrl = baseUrl });

// 1. createInbox — address is live immediately.
var inbox = await wm.CreateInboxAsync();
var inboxId = inbox.GetProperty("id").GetString()!;
var address = inbox.GetProperty("address").GetString()!;
Console.WriteLine($"inbox: {inboxId} {address}");

// 2. simulate a verification-code email (test/bootstrap keys only, FAKE transport).
await wm.SimulateAsync(inboxId, new { scenario = "code" });
Console.WriteLine("simulated: code");

// 3. waitForCode — returns the extracted code.
var result = await wm.WaitForCodeAsync(inboxId, new WaitForOptions { TimeoutSeconds = 30 });
Console.WriteLine($"wait: {result.GetRawText()}");

var status = result.GetProperty("status").GetString();
var code = result.TryGetProperty("code", out var c) ? c.GetString() : null;
if (status != "matched" || code != "042069")
{
    Console.Error.WriteLine($"FAIL: expected matched code 042069, got status={status} code={code}");
    return 1;
}

Console.WriteLine("PASS: golden path — createInbox → simulate → waitForCode == 042069 (FAKE transport)");
return 0;
