package httpapi

import (
	"encoding/json"
	"net/http"
)

type problem struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type response struct {
	Data     any            `json:"data"`
	Metadata map[string]any `json:"metadata"`
	Error    *problem       `json:"error"`
}

func write(w http.ResponseWriter, status int, body response) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}

func Success(w http.ResponseWriter, status int, data any) {
	write(w, status, response{Data: data, Metadata: map[string]any{}})
}

func Failure(w http.ResponseWriter, status int, code, message string) {
	write(w, status, response{Metadata: map[string]any{}, Error: &problem{Code: code, Message: message}})
}
