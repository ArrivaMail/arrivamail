//go:build smoke

package arrivamail_test

import (
	"context"
	"os"
	"testing"
	"time"

	arrivamail "github.com/arrivamail/arrivamail/sdk/go"
)

// TestSmokeGoldenPath runs the golden path against a locally booted app
// (see SDK_CONTRACT.md). It is env-gated: it skips unless both
// ARRIVAMAIL_API_KEY (the bootstrap secret) and ARRIVAMAIL_BASE_URL are set.
//
// Transport is FAKE locally — no real mail is sent or received.
//
//	go test -tags smoke -run TestSmokeGoldenPath -v .
func TestSmokeGoldenPath(t *testing.T) {
	if os.Getenv("ARRIVAMAIL_API_KEY") == "" || os.Getenv("ARRIVAMAIL_BASE_URL") == "" {
		t.Skip("ARRIVAMAIL_API_KEY / ARRIVAMAIL_BASE_URL not set — skipping live smoke")
	}
	t.Log("transport: FAKE (local app) — no real mail is sent or received")
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	boot, err := arrivamail.NewClient("", "")
	if err != nil {
		t.Fatalf("client: %v", err)
	}
	inbox, err := boot.CreateInbox(ctx, &arrivamail.CreateInboxRequest{Label: "go-sdk-smoke"})
	if err != nil {
		t.Fatalf("createInbox: %v", err)
	}
	minted, err := boot.CreateAPIKey(ctx, &arrivamail.CreateAPIKeyRequest{Mode: "test"})
	if err != nil {
		t.Fatalf("createApiKey(test): %v", err)
	}
	testKey := minted.APIKey
	if testKey == "" {
		testKey = minted.Key
	}
	if testKey == "" {
		t.Fatalf("createApiKey(test): no api_key in response: %s", string(minted.Raw))
	}
	testClient, err := arrivamail.NewClient(testKey, boot.BaseURL())
	if err != nil {
		t.Fatalf("test client: %v", err)
	}
	if _, err := testClient.Simulate(ctx, inbox.ID, &arrivamail.SimulateRequest{Scenario: "code"}); err != nil {
		t.Fatalf("simulate: %v", err)
	}
	result, err := testClient.WaitForCode(ctx, inbox.ID, &arrivamail.WaitForOptions{TimeoutSeconds: 15})
	if err != nil {
		t.Fatalf("waitForCode: %v", err)
	}
	if result.Status != "matched" || result.Code != "042069" {
		t.Fatalf("waitForCode: status=%q code=%q, want matched/042069", result.Status, result.Code)
	}
	t.Logf("SMOKE PASS: code=%s inbox=%s", result.Code, inbox.Address)
}
