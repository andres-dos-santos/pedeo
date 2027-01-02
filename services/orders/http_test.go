package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"
)

func TestDocsEnabled(t *testing.T) {
	for _, env := range []string{"development", "", "production", "staging", "dev"} {
		if docsEnabled(env) != (env == "development") {
			t.Errorf("unexpected docs access for %q", env)
		}
	}
}

func get(t *testing.T, h http.Handler, path string, status int) *httptest.ResponseRecorder {
	t.Helper()
	res := httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, path, nil))
	if res.Code != status {
		t.Fatalf("%s: got %d, want %d", path, res.Code, status)
	}
	return res
}

func TestProductionHidesDocsButKeepsHealth(t *testing.T) {
	h, err := newHandler("production", nil, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{"/docs", "/docs/", "/openapi.json", "/docs/swagger-ui.css"} {
		get(t, h, p, 404)
	}
	get(t, h, "/health", 200)
}

func TestPublishedRoutesAndHealthContract(t *testing.T) {
	h, err := newHandler("development", nil, "")
	if err != nil {
		t.Fatal(err)
	}
	ui := get(t, h, "/docs/", 200)
	if !strings.Contains(ui.Body.String(), "/openapi.json") {
		t.Fatal("Swagger UI missing spec URL")
	}
	spec := get(t, h, "/openapi.json", 200)
	doc, err := openapi3.NewLoader().LoadFromData(spec.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if err = doc.Validate(context.Background()); err != nil {
		t.Fatal(err)
	}
	if doc.Paths.Value("/orders/validate") != nil {
		t.Fatal("removed /orders/validate path is still published")
	}
	path := doc.Paths.Value("/health")
	if doc.OpenAPI != "3.0.3" || path == nil || path.Get == nil {
		t.Fatal("missing GET /health in OpenAPI 3.0.3")
	}
	response := path.Get.Responses.Status(200)
	if response == nil {
		t.Fatal("missing 200 response")
	}
	media := response.Value.Content.Get("application/json")
	if media == nil || media.Schema == nil {
		t.Fatal("missing JSON schema")
	}
	res := get(t, h, "/health", 200)
	if res.Header().Get("Content-Type") != "application/json" {
		t.Fatal("expected JSON")
	}
	var body map[string]any
	if err = json.Unmarshal(res.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if err = media.Schema.Value.VisitJSON(body); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(body, media.Example) ||
		!reflect.DeepEqual(body, map[string]any{"data": map[string]any{"service": "orders", "status": "ok"}, "metadata": map[string]any{}, "error": nil}) {
		t.Fatalf("unexpected response or stale example: %v", body)
	}
}

func TestRoutingFailures(t *testing.T) {
	h, err := newHandler("production", nil, "")
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		method, path string
		status       int
		code, allow  string
	}{
		{http.MethodGet, "/unknown", http.StatusNotFound, "not_found", ""},
		{http.MethodGet, "/orders", http.StatusMethodNotAllowed, "method_not_allowed", "POST"},
		{http.MethodGet, "/orders/validate", http.StatusNotFound, "not_found", ""},
		{http.MethodPost, "/orders/validate", http.StatusNotFound, "not_found", ""},
	} {
		res := httptest.NewRecorder()
		h.ServeHTTP(res, httptest.NewRequest(tc.method, tc.path, nil))
		if res.Code != tc.status {
			t.Fatalf("%s %s: got %d, want %d", tc.method, tc.path, res.Code, tc.status)
		}

		var body map[string]any
		if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if len(body) != 3 || body["data"] != nil || !reflect.DeepEqual(body["metadata"], map[string]any{}) || body["error"].(map[string]any)["code"] != tc.code || res.Header().Get("Allow") != tc.allow {
			t.Fatalf("unexpected response %v", body)
		}
	}
}
