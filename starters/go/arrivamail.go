package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const api = "https://api.arrivamail.com"

var client = &http.Client{Timeout: 90 * time.Second}

// Message is one email.
type Message struct {
	Direction string `json:"direction"`
	Subject   string `json:"subject"`
	Snippet   string `json:"snippet"`
	From      struct {
		Address string `json:"address"`
	} `json:"from"`
}

func call(ctx context.Context, method, path, key string, body, out any) error {
	var payload io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		payload = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, api+path, payload)
	if err != nil {
		return err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if key != "" {
		req.Header.Set("Authorization", "Bearer "+key)
	}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		var e struct {
			Error struct {
				Message    string `json:"message"`
				NextAction any    `json:"next_action"`
			} `json:"error"`
		}
		_ = json.NewDecoder(res.Body).Decode(&e)
		next, _ := e.Error.NextAction.(string)
		return fmt.Errorf("arrivamail: %d %s", res.StatusCode, strings.TrimSpace(e.Error.Message+" "+next))
	}
	return json.NewDecoder(res.Body).Decode(out)
}

// SendEmail sends one plain-text email and returns its status.
func SendEmail(ctx context.Context, key, from, to, subject, text string) (string, error) {
	var out struct {
		Status string `json:"status"`
	}
	err := call(ctx, "POST", "/v1/messages/send", key, map[string]any{"from": from, "to": []string{to}, "subject": subject, "text": text}, &out)
	return out.Status, err
}

// ReceivedEmails lists the emails that arrived in an inbox.
func ReceivedEmails(ctx context.Context, key, inboxID string) ([]Message, error) {
	var out struct {
		Data []Message `json:"data"`
	}
	if err := call(ctx, "GET", "/v1/inboxes/"+inboxID+"/messages", key, nil, &out); err != nil {
		return nil, err
	}
	in := []Message{}
	for _, m := range out.Data {
		if m.Direction == "inbound" {
			in = append(in, m)
		}
	}
	return in, nil
}
