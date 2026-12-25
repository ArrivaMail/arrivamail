// A small web server that sends a welcome email and reads the replies.
//
//	go run . setup   opens a free account and saves its key in .env
//	go run .         starts the server on http://127.0.0.1:8080
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/mail"
	"os"
	"strings"
)

func setup() error {
	if _, err := os.Stat(".env"); err == nil {
		fmt.Println(".env already exists, so nothing was changed.")
		return nil
	}
	var made struct {
		APIKey   string `json:"api_key"`
		ClaimURL string `json:"claim_url"`
		Inbox    struct {
			ID      string `json:"id"`
			Address string `json:"address"`
		} `json:"inbox"`
	}
	if err := call(context.Background(), "POST", "/v1/sandbox/provision", "", map[string]string{"source": "starter-go"}, &made); err != nil {
		return err
	}
	env := fmt.Sprintf("ARRIVAMAIL_API_KEY=%s\nARRIVAMAIL_INBOX_ID=%s\nARRIVAMAIL_FROM=%s\n", made.APIKey, made.Inbox.ID, made.Inbox.Address)
	if err := os.WriteFile(".env", []byte(env), 0o600); err != nil {
		return err
	}
	fmt.Printf("Your email address: %s\nYour key is saved in .env. Keep that file private.\n\nKeep the account and allow sending to new people (free, no card):\n%s\n\nNext: go run .\n", made.Inbox.Address, made.ClaimURL)
	return nil
}

func loadEnv() {
	b, err := os.ReadFile(".env")
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(b), "\n") {
		if name, value, ok := strings.Cut(line, "="); ok && os.Getenv(name) == "" {
			os.Setenv(name, strings.TrimSpace(value))
		}
	}
}

func reply(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func main() {
	if len(os.Args) > 1 && os.Args[1] == "setup" {
		if err := setup(); err != nil {
			log.Fatal(err)
		}
		return
	}
	loadEnv()
	key, inbox, from := os.Getenv("ARRIVAMAIL_API_KEY"), os.Getenv("ARRIVAMAIL_INBOX_ID"), os.Getenv("ARRIVAMAIL_FROM")
	if key == "" {
		log.Fatal("ARRIVAMAIL_API_KEY is not set. Run: go run . setup")
	}

	mux := http.NewServeMux()
	// Add a rate limit before you launch, so nobody can use this to email strangers.
	mux.HandleFunc("POST /signup", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Email string `json:"email"`
		}
		_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&body)
		to, err := mail.ParseAddress(body.Email)
		if err != nil {
			reply(w, 422, map[string]string{"error": "Enter a valid email address."})
			return
		}
		status, err := SendEmail(r.Context(), key, from, to.Address, "Welcome!", "Thanks for signing up. Reply to this email and we will read it.")
		switch {
		case err != nil:
			log.Print(err)
			reply(w, 502, map[string]string{"error": "We could not send your email. Please try again."})
		case status == "pending_approval":
			reply(w, 200, map[string]string{"status": "waiting", "message": "Your email is waiting for your approval. Open the link that setup printed to approve it."})
		default:
			reply(w, 200, map[string]string{"status": "sent", "message": "Your welcome email is on its way."})
		}
	})
	// The inbox has no sign-in, so this server listens only on your own
	// computer. Put your own sign-in in front of it before you deploy.
	mux.HandleFunc("GET /inbox", func(w http.ResponseWriter, r *http.Request) {
		mails, err := ReceivedEmails(r.Context(), key, inbox)
		if err != nil {
			log.Print(err)
			reply(w, 502, map[string]string{"error": "We could not read the inbox."})
			return
		}
		reply(w, 200, mails)
	})
	log.Printf("Listening on http://127.0.0.1:8080 as %s", from)
	log.Fatal(http.ListenAndServe("127.0.0.1:8080", mux))
}
