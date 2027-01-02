package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/application"
	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
	"github.com/getkin/kin-openapi/openapi3"
	"github.com/golang-jwt/jwt/v5"
)

type orderStore struct {
	calls int
	order domain.Order
}

func (s *orderStore) CreateOnce(_ context.Context, key string, o domain.Order, total int64) (application.Receipt, error) {
	s.calls++
	s.order = o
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
	h, err := newHandler("production", store, "")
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

func TestCreateOrderCustomerSession(t *testing.T) {
	userID := "a08be630-53df-4e77-b3af-1a8419c933ca"
	const secret = "disposable-test-key-at-least-32-bytes"
	const body = `{"restaurant_id":"764aae53-aaf1-439b-a204-958d7f868151","customer_name":"Ana","items":[{"name":"Café","quantity":1,"unit_price_cents":350}]}`

	if _, err := newHandler("production", nil, "short"); err == nil {
		t.Fatal("expected invalid JWT_SECRET to fail startup")
	}

	issue := func(claim string, value any, key string, method jwt.SigningMethod, tokenType string) string {
		t.Helper()
		now := time.Now()
		claims := jwt.MapClaims{"sub": userID, "iss": "pedeo-users", "aud": "pedeo-api", "iat": now.Unix(), "exp": now.Add(time.Minute).Unix()}
		if claim != "" {
			claims[claim] = value
		}
		token := jwt.NewWithClaims(method, claims)
		token.Header["typ"] = tokenType
		raw, err := token.SignedString([]byte(key))
		if err != nil {
			t.Fatal(err)
		}
		return "Bearer " + raw
	}

	valid := issue("", nil, secret, jwt.SigningMethodHS256, "JWT")
	withID := strings.Replace(body, `"customer_name"`, `"customer_id":"`+userID+`","customer_name"`, 1)
	for _, tc := range []struct {
		name, secret, body string
		auth               []string
		status             int
		errorCode          string
		wantID             *string
	}{
		{"guest", secret, body, nil, 201, "", nil},
		{"guest without secret", "", body, nil, 201, "", nil},
		{"signed in", secret, body, []string{valid}, 201, "", &userID},
		{"body ID as guest", secret, withID, nil, 400, "invalid_order", nil},
		{"body ID with token", secret, withID, []string{valid}, 400, "invalid_order", nil},
		{"missing pickup name", secret, strings.Replace(body, "Ana", "", 1), []string{valid}, 400, "invalid_order", nil},
		{"authentication unavailable", "", body, []string{valid}, 503, "authentication_unavailable", nil},
		{"empty header", secret, body, []string{""}, 401, "invalid_session", nil},
		{"wrong scheme", secret, body, []string{"Basic example"}, 401, "invalid_session", nil},
		{"two headers", secret, body, []string{valid, valid}, 401, "invalid_session", nil},
		{"malformed token", secret, body, []string{"Bearer invalid"}, 401, "invalid_session", nil},
		{"other key", secret, body, []string{issue("", nil, secret+"-other", jwt.SigningMethodHS256, "JWT")}, 401, "invalid_session", nil},
		{"other algorithm", secret, body, []string{issue("", nil, secret, jwt.SigningMethodHS384, "JWT")}, 401, "invalid_session", nil},
		{"other type", secret, body, []string{issue("", nil, secret, jwt.SigningMethodHS256, "other")}, 401, "invalid_session", nil},
		{"other issuer", secret, body, []string{issue("iss", "other", secret, jwt.SigningMethodHS256, "JWT")}, 401, "invalid_session", nil},
		{"other audience", secret, body, []string{issue("aud", "other", secret, jwt.SigningMethodHS256, "JWT")}, 401, "invalid_session", nil},
		{"invalid subject", secret, body, []string{issue("sub", "Ana", secret, jwt.SigningMethodHS256, "JWT")}, 401, "invalid_session", nil},
		{"missing issued at", secret, body, []string{issue("iat", nil, secret, jwt.SigningMethodHS256, "JWT")}, 401, "invalid_session", nil},
		{"missing expiration", secret, body, []string{issue("exp", nil, secret, jwt.SigningMethodHS256, "JWT")}, 401, "invalid_session", nil},
		{"expired", secret, body, []string{issue("exp", time.Now().Add(-time.Minute).Unix(), secret, jwt.SigningMethodHS256, "JWT")}, 401, "invalid_session", nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := new(orderStore)
			h, err := newHandler("production", store, tc.secret)
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest("POST", "/orders", strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Idempotency-Key", "pickup")
			for _, value := range tc.auth {
				req.Header.Add("Authorization", value)
			}
			res := httptest.NewRecorder()
			h.ServeHTTP(res, req)

			if res.Code != tc.status {
				t.Fatalf("got %d, want %d: %s", res.Code, tc.status, res.Body.String())
			}
			if tc.errorCode != "" {
				var got struct{ Error struct{ Code string } }
				if err := json.Unmarshal(res.Body.Bytes(), &got); err != nil || got.Error.Code != tc.errorCode || store.calls != 0 {
					t.Fatalf("got %s and %d writes", res.Body.String(), store.calls)
				}
				return
			}
			if store.calls != 1 || !reflect.DeepEqual(store.order.CustomerID, tc.wantID) || store.order.CustomerName != "Ana" {
				t.Fatalf("incorrect customer saved: %+v", store.order)
			}
		})
	}
}
