<?php

declare(strict_types=1);

/**
 * Smoke test — golden path against a locally booted ArrivaMail app.
 *
 * Boot the app first (transport is FAKE locally — results prove the
 * client and API agree, not that real mail moved):
 *
 *   cd <server-repo>/app
 *   BOOTSTRAP_SECRET=<any-secret> PORT=8799 ARRIVAMAIL_TRANSPORT=fake npx tsx src/server.ts
 *
 * Then:
 *
 *   ARRIVAMAIL_API_KEY=<that secret> ARRIVAMAIL_BASE_URL=http://127.0.0.1:8799 \
 *     php examples/smoke.php
 *
 * Env-gated: with no ARRIVAMAIL_API_KEY set it prints a skip notice and
 * exits 0 without touching the network.
 */

require __DIR__ . '/../vendor/autoload.php';

use ArrivaMail\Client;
use ArrivaMail\ArrivaMailException;

if (!getenv('ARRIVAMAIL_API_KEY')) {
    echo "SKIP: ARRIVAMAIL_API_KEY is not set — smoke test not run.\n";
    echo "Boot the local app (ARRIVAMAIL_TRANSPORT=fake) and re-run with\n";
    echo "ARRIVAMAIL_API_KEY + ARRIVAMAIL_BASE_URL set. See README.md.\n";
    exit(0);
}

echo "Transport note: local app runs ARRIVAMAIL_TRANSPORT=fake — FAKE transport, no real mail moves.\n";

try {
    $wm = new Client();

    // Golden path, test-key variant: createInbox → simulate → waitForCode.
    $inbox = $wm->createInbox();
    echo 'Inbox: ' . $inbox['address'] . ' (' . $inbox['id'] . ")\n";

    $wm->simulate($inbox['id'], 'code');

    $result = $wm->waitForCode($inbox['id'], ['timeout' => 30]);
    if (($result['status'] ?? null) !== 'matched') {
        fwrite(STDERR, 'FAIL: waitForCode did not match: ' . json_encode($result) . "\n");
        exit(1);
    }
    echo 'Code: ' . $result['code'] . "\n";

    if (($result['code'] ?? null) === '042069') {
        echo "PASS: deterministic simulate code 042069 received (FAKE transport).\n";
    } else {
        echo "PASS: waitForCode matched (code was not the deterministic simulate code).\n";
    }
    exit(0);
} catch (ArrivaMailException $e) {
    fwrite(STDERR, 'FAIL: ArrivaMailException [' . $e->errorCode . '] ' . $e->getMessage()
        . ($e->nextAction !== null ? ' — next: ' . $e->nextAction : '') . "\n");
    exit(1);
}
