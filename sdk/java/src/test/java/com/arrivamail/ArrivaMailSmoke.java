package com.arrivamail;

import java.util.Map;

/**
 * Env-gated smoke for the golden path against a locally booted app
 * (transport is FAKE locally -- see sdk/SDK_CONTRACT.md):
 *
 * <pre>
 * cd <server-repo>/app
 * BOOTSTRAP_SECRET=&lt;any-secret&gt; PORT=8799 ARRIVAMAIL_TRANSPORT=fake npx tsx src/server.ts
 * ARRIVAMAIL_API_KEY=&lt;that secret&gt; ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799 \
 *   java -cp out com.arrivamail.ArrivaMailSmoke
 * </pre>
 *
 * Flow: with the bootstrap secret, mint a test key (simulate is test-only),
 * then createInbox -> simulate(inbox, "code") -> waitForCode, expecting the
 * deterministic code 042069. Exits 0 on PASS (or SKIP when env is unset),
 * 1 on FAIL.
 */
public final class ArrivaMailSmoke {

    public static void main(String[] args) {
        String key = System.getenv("ARRIVAMAIL_API_KEY");
        String base = System.getenv("ARRIVAMAIL_BASE_URL");
        if (key == null || key.isBlank() || base == null || base.isBlank()) {
            System.out.println("SKIP: set ARRIVAMAIL_API_KEY and ARRIVAMAIL_BASE_URL to run the smoke.");
            return;
        }
        try {
            ArrivaMail boot = ArrivaMail.builder().apiKey(key).baseUrl(base).build();

            // Mint a test key (simulate requires test credentials).
            Map<String, Object> minted = boot.createApiKey(Map.of("mode", "test"));
            String testKey = String.valueOf(minted.get("api_key"));
            if (!testKey.startsWith("ak_test_")) {
                throw new IllegalStateException("expected an ak_test_ key, got: " + minted.keySet());
            }
            ArrivaMail wm = ArrivaMail.builder().apiKey(testKey).baseUrl(base).build();

            // Golden path, 3 calls: createInbox -> simulate -> waitForCode.
            Inbox inbox = wm.createInbox();
            System.out.println("inbox: id=" + inbox.id() + " address=" + inbox.address());
            if (inbox.id() == null || inbox.address() == null) {
                throw new IllegalStateException("inbox missing id/address: " + inbox.raw());
            }

            Map<String, Object> sim = wm.simulate(inbox.id());
            System.out.println("simulate: " + sim);

            WaitResult r = wm.waitFor(ArrivaMail.WaitOptions.builder(inbox.id())
                    .forTarget("code").timeoutSeconds(30).build());
            System.out.println("waitForCode: status=" + r.status() + " code=" + r.code());
            if (!r.matched() || !"042069".equals(r.code())) {
                throw new IllegalStateException("expected matched code 042069, got status="
                        + r.status() + " code=" + r.code() + " raw=" + r.raw());
            }

            // A short wait on a fresh inbox must be a timeout RESULT, not an error.
            Inbox inbox2 = wm.createInbox();
            WaitResult t = wm.waitFor(ArrivaMail.WaitOptions.builder(inbox2.id())
                    .forTarget("code").timeoutSeconds(2).build());
            System.out.println("timeout-check: status=" + t.status() + " waited_ms=" + t.waitedMs()
                    + " cursor=" + t.cursor());
            if (!t.timedOut()) throw new IllegalStateException("expected timeout result, got " + t.raw());

            System.out.println("SMOKE PASS (FAKE transport, local app)");
        } catch (ArrivaMailException e) {
            System.out.println("SMOKE FAIL: " + e);
            System.exit(1);
        } catch (RuntimeException e) {
            System.out.println("SMOKE FAIL: " + e.getMessage());
            System.exit(1);
        }
    }
}
