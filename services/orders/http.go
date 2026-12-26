package main

import (
	_ "embed"
	"encoding/json"
	"net/http"

	httpapi "github.com/andres-dos-santos/pedeo/services/orders/internal/adapters/in/http"
	"github.com/andres-dos-santos/pedeo/services/orders/internal/application"
	"github.com/getkin/kin-openapi/openapi3"
	"github.com/swaggest/swgui/v5emb"
)

//go:embed docs/openapi.yaml
var specification []byte

func docsEnabled(environment string) bool {
	return environment == "development"
}

func newHandler(environment string, store application.Store) (http.Handler, error) {
	mux := http.NewServeMux()

	mux.HandleFunc("POST /orders", httpapi.CreateOrder(application.CreateOrder{Store: store}))
	mux.HandleFunc("POST /orders/validate", httpapi.ValidateOrders(application.ValidateOrders))
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		httpapi.Success(w, http.StatusOK, map[string]string{"service": "orders", "status": "ok"})
	})

	mux.HandleFunc("/orders", methodNotAllowed("POST"))
	mux.HandleFunc("/orders/validate", methodNotAllowed("POST"))
	mux.HandleFunc("/health", methodNotAllowed("GET, HEAD"))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		httpapi.Failure(w, http.StatusNotFound, "not_found", "Route not found.")
	})

	if docsEnabled(environment) {
		doc, err := openapi3.NewLoader().LoadFromData(specification)
		if err != nil {
			return nil, err
		}
		data, err := json.Marshal(doc)
		if err != nil {
			return nil, err
		}
		mux.HandleFunc("GET /openapi.json", func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.Write(data)
		})
		mux.Handle("GET /docs/", v5emb.New("Pedeo Orders", "/openapi.json", "/docs/"))
	}

	return mux, nil
}

func methodNotAllowed(allow string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Allow", allow)
		httpapi.Failure(w, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed.")
	}
}
