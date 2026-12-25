package main

import (
	_ "embed"
	"encoding/json"
	"net/http"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/swaggest/swgui/v5emb"
)

//go:embed docs/openapi.yaml
var specification []byte

func docsEnabled(environment string) bool {
	return environment == "development"
}

func newHandler(environment string) (http.Handler, error) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"service": "orders", "status": "ok"})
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
