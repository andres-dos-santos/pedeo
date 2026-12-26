package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"
)

func TestValidateOrdersMatchesPublishedContract(t *testing.T) {
	store := new(orderStore)
	h, err := newHandler("development", store)
	if err != nil {
		t.Fatal(err)
	}

	spec := get(t, h, "/openapi.json", http.StatusOK)
	doc, err := openapi3.NewLoader().LoadFromData(spec.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}

	path := doc.Paths.Value("/orders/validate")
	if path == nil || path.Post == nil {
		t.Fatal("missing POST /orders/validate")
	}

	operation := path.Post
	request := operation.RequestBody.Value.Content.Get("application/json")
	body, err := json.Marshal(request.Example)
	if err != nil {
		t.Fatal(err)
	}

	tests := []struct {
		name   string
		body   []byte
		status int
	}{
		{"valid batch", body, http.StatusOK},
		{"incorrect item total", []byte(`[{"productId":"prod-001","quantity":2,"unitPrice":12.50,"total":12.50}]`), http.StatusBadRequest},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/orders/validate", bytes.NewReader(tt.body))
			req.Header.Set("Content-Type", "application/json")
			h.ServeHTTP(res, req)

			if res.Code != tt.status || res.Header().Get("Content-Type") != "application/json" {
				t.Fatalf("unexpected response: HTTP %d, %v, %s", res.Code, res.Header(), res.Body)
			}

			media := operation.Responses.Status(tt.status).Value.Content.Get("application/json")
			var response map[string]any
			if err := json.Unmarshal(res.Body.Bytes(), &response); err != nil {
				t.Fatal(err)
			}
			if err := media.Schema.Value.VisitJSON(response); err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(response, media.Example) {
				t.Fatalf("response %v differs from documented example %v", response, media.Example)
			}

			if tt.status == http.StatusOK {
				if err := request.Schema.Value.VisitJSON(request.Example); err != nil {
					t.Fatal(err)
				}
				if !reflect.DeepEqual(response["data"], request.Example) {
					t.Fatalf("response data %v differs from request %v", response["data"], request.Example)
				}
			}
		})
	}

	if store.calls != 0 {
		t.Fatalf("validation wrote %d orders", store.calls)
	}
}

func TestValidateOrdersRejectsInvalidRequest(t *testing.T) {
	h, err := newHandler("production", nil)
	if err != nil {
		t.Fatal(err)
	}

	for _, body := range []string{
		``,
		`{}`,
		`null`,
		`[]`,
		`[null]`,
		`[{"productId":"prod-001","quantity":1,"unitPrice":0}]`,
		`[{"productId":"prod-001","quantity":1,"unitPrice":"0","total":0}]`,
		`[{"productId":"prod-001","quantity":1.5,"unitPrice":0,"total":0}]`,
		`[{"productId":"prod-001","quantity":1,"unitPrice":1e1000000,"total":0}]`,
		`[{"productId":"prod-001","quantity":1,"unitPrice":0,"total":0,"extra":0}]`,
		`[{"productId":"prod-001","quantity":1,"unitPrice":0,"total":0}] {}`,
	} {
		t.Run(body, func(t *testing.T) {
			res := httptest.NewRecorder()
			h.ServeHTTP(res, httptest.NewRequest(http.MethodPost, "/orders/validate", strings.NewReader(body)))

			if res.Code != http.StatusBadRequest {
				t.Fatalf("got HTTP %d, want 400: %s", res.Code, res.Body)
			}
		})
	}
}
