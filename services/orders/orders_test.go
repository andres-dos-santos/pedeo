package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/application"
	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
	"github.com/getkin/kin-openapi/openapi3"
)

type orderStore struct{ calls int }

func (s *orderStore) CreateOnce(_ context.Context, key string, o domain.Order, total int64) (application.Receipt, error) {
	s.calls++
	r := application.Receipt{ID: "56a4cf00-79bd-4df9-914a-2bd57f316052", Status: "received", TotalCents: total, Created: true}
	switch key {
	case "repeat":
		r.Created = false
		r.Status = "accepted"
	case "different":
		return application.Receipt{}, application.ErrConflict
	case "failure":
		return application.Receipt{}, errors.New("private database error")
	}
	return r, nil
}

func TestCreateOrderContract(t *testing.T) {
	doc, err := openapi3.NewLoader().LoadFromData(specification)
	if err != nil {
		t.Fatal(err)
	}
	op := doc.Paths.Value("/orders").Post
	media := op.RequestBody.Value.Content.Get("application/json")
	if err := media.Schema.Value.VisitJSON(media.Example); err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(media.Example)
	if err != nil {
		t.Fatal(err)
	}
	body := string(raw)
	store := new(orderStore)
	h, err := newHandler("production", store)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		key, body, mime string
		code            int
	}{
		{"pickup-42", body, "application/json", 201},
		{"repeat", body, "application/json", 200},
		{"different", body, "application/json", 409},
		{"failure", body, "application/json", 503},
		{"", body, "application/json", 400},
		{"k", body + "{}", "application/json", 400},
		{"k", strings.Replace(body, "unit_price_cents", "unknown", 1), "application/json", 400},
		{"k", strings.Replace(body, "764aae53", "bad", 1), "application/json", 400},
		{"k", strings.Replace(body, "350", "null", 1), "application/json", 400},
		{"k", strings.Repeat(" ", 65537), "application/json", 413},
		{"k", body, "text/plain", 415},
	} {
		req := httptest.NewRequest("POST", "/orders", strings.NewReader(tc.body))
		req.Header.Set("Content-Type", tc.mime)
		if tc.key != "" {
			req.Header.Set("Idempotency-Key", tc.key)
		}
		res := httptest.NewRecorder()
		h.ServeHTTP(res, req)
		if res.Code != tc.code || res.Header().Get("Content-Type") != "application/json" {
			t.Fatalf("%q: got %d want %d", tc.key, res.Code, tc.code)
		}
		var actual any
		if err := json.Unmarshal(res.Body.Bytes(), &actual); err != nil {
			t.Fatal(err)
		}
		published := op.Responses.Status(tc.code).Value.Content.Get("application/json")
		if err := published.Schema.Value.VisitJSON(actual); err != nil {
			t.Fatal(err)
		}
		envelope := actual.(map[string]any)
		if len(envelope) != 3 || !reflect.DeepEqual(envelope["metadata"], map[string]any{}) || (tc.code < 400) != (envelope["error"] == nil && envelope["data"] != nil) {
			t.Fatalf("unexpected response for %d: %v", tc.code, envelope)
		}
		if err := published.Schema.Value.VisitJSON(envelope["data"]); err == nil {
			t.Fatalf("unwrapped response accepted for %d", tc.code)
		}
		if !reflect.DeepEqual(actual, published.Example) {
			t.Fatalf("stale example %d: %v", tc.code, actual)
		}
	}
	if store.calls != 4 {
		t.Fatalf("unexpected writes: %d", store.calls)
	}
}
