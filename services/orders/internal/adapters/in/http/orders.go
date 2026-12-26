package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"time"
	"unicode/utf8"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/application"
	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

type request struct {
	RestaurantID string  `json:"restaurant_id"`
	CustomerID   *string `json:"customer_id"`
	CustomerName string  `json:"customer_name"`
	Notes        *string `json:"notes"`
	Items        []struct {
		Name     string `json:"name"`
		Quantity int64  `json:"quantity"`
		Price    *int64 `json:"unit_price_cents"`
	} `json:"items"`
}

func decode(data []byte) (domain.Order, error) {
	var req request
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if !utf8.Valid(data) || dec.Decode(&req) != nil || dec.Decode(new(any)) != io.EOF {
		return domain.Order{}, domain.ErrInvalidOrder
	}
	o := domain.Order{RestaurantID: req.RestaurantID, CustomerID: req.CustomerID, CustomerName: req.CustomerName, Notes: req.Notes}
	for _, i := range req.Items {
		if i.Price == nil {
			return domain.Order{}, domain.ErrInvalidOrder
		}
		o.Items = append(o.Items, domain.Item{Name: i.Name, Quantity: i.Quantity, UnitPriceCents: *i.Price})
	}
	return o, nil
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}

func CreateOrder(c application.CreateOrder) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		fail := func(code int, msg string) { writeJSON(w, code, map[string]string{"error": msg}) }
		if typ, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || typ != "application/json" {
			fail(415, "unsupported_media_type")
			return
		}
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 65536))
		var large *http.MaxBytesError
		if errors.As(err, &large) {
			fail(413, "body_too_large")
			return
		}
		if err != nil || len(r.Header.Values("Idempotency-Key")) != 1 {
			fail(400, "invalid_order")
			return
		}
		o, err := decode(data)
		if err != nil {
			fail(400, "invalid_order")
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()
		receipt, err := c.Execute(ctx, r.Header.Get("Idempotency-Key"), o)
		switch {
		case errors.Is(err, domain.ErrInvalidOrder):
			fail(400, "invalid_order")
		case errors.Is(err, application.ErrConflict):
			fail(409, "idempotency_conflict")
		case err != nil:
			fail(503, "order_unavailable")
		default:
			status := http.StatusOK
			if receipt.Created {
				status = http.StatusCreated
			}
			writeJSON(w, status, map[string]any{"id": receipt.ID, "status": receipt.Status, "total_cents": receipt.TotalCents})
		}
	}
}
