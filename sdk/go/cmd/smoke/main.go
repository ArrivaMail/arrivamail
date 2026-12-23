// Command smoke runs the ArrivaMail golden path against a running app:
//
//	createInbox → simulate (test key) → waitForCode == 042069
//
// Environment:
//
//	ARRIVAMAIL_API_KEY   bootstrap secret (used to create the inbox and to
//	                   mint the ak_test_… key that Simulate requires)
//	ARRIVAMAIL_BASE_URL  e.g. http://127.0.0.1:8799
//
// Transport is FAKE when the app is booted locally with
// ARRIVAMAIL_TRANSPORT=fake — no real mail is sent or received.
package main

import (
	"context"
	"fmt"
	"os"
	"time"

	arrivamail "github.com/arrivamail/arrivamail/sdk/go"
)

func fatal(format string, args ...any) {
	fmt.Printf("SMOKE FAIL: "+format+"\n", args...)
	os.Exit(1)
}

func main() {
	fmt.Println("transport: FAKE (local app) — no real mail is sent or received")
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	boot, err := arrivamail.NewClient("", "")
	if err != nil {
		fatal("client: %v", err)
	}
	inbox, err := boot.CreateInbox(ctx, &arrivamail.CreateInboxRequest{Label: "go-sdk-smoke"})
	if err != nil {
		fatal("createInbox: %v", err)
	}
	fmt.Printf("inbox: %s (%s)\n", inbox.ID, inbox.Address)

	// Simulate requires a test key; mint one with the bootstrap key.
	minted, err := boot.CreateAPIKey(ctx, &arrivamail.CreateAPIKeyRequest{Mode: "test"})
	if err != nil {
		fatal("createApiKey(test): %v", err)
	}
	testKey := minted.APIKey
	if testKey == "" {
		testKey = minted.Key
	}
	if testKey == "" {
		fatal("createApiKey(test): no api_key in response: %s", string(minted.Raw))
	}
	test, err := arrivamail.NewClient(testKey, boot.BaseURL())
	if err != nil {
		fatal("test client: %v", err)
	}
	sim, err := test.Simulate(ctx, inbox.ID, &arrivamail.SimulateRequest{Scenario: "code"})
	if err != nil {
		fatal("simulate: %v", err)
	}
	fmt.Printf("simulated message(s): %v\n", sim.MessageIDs)

	result, err := test.WaitForCode(ctx, inbox.ID, &arrivamail.WaitForOptions{TimeoutSeconds: 15})
	if err != nil {
		fatal("waitForCode: %v", err)
	}
	if result.Status != "matched" {
		fatal("waitForCode: status=%q, want matched (raw: %s)", result.Status, string(result.Raw))
	}
	fmt.Printf("code: %s\n", result.Code)
	if result.Code != "042069" {
		fatal("waitForCode: code=%q, want 042069", result.Code)
	}
	fmt.Println("SMOKE PASS: golden path returned code 042069 (transport: FAKE)")
}
