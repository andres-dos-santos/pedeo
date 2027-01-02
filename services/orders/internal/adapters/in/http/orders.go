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
	CustomerName string  `json:"customer_name"`
	Notes        *string `json:"notes"`
	Delivery     *struct {
		Street       string `json:"street"`
		StreetNumber string `json:"street_number"`
		Neighborhood string `json:"neighborhood"`
		City         string `json:"city"`
		State        string `json:"state"`
		PostalCode   string `json:"postal_code"`
		FeeCents     *int64 `json:"fee_cents"`
	} `json:"delivery"`
	Items []struct {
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
	o := domain.Order{RestaurantID: req.RestaurantID, CustomerName: req.CustomerName, Notes: req.Notes}
	if d := req.Delivery; d != nil {
		if d.FeeCents == nil {
			return domain.Order{}, domain.ErrInvalidOrder
		}
		o.Delivery = &domain.Delivery{
			Street: d.Street, StreetNumber: d.StreetNumber, Neighborhood: d.Neighborhood,
			City: d.City, State: d.State, PostalCode: d.PostalCode, FeeCents: *d.FeeCents,
		}
	}
	for _, i := range req.Items {
		if i.Price == nil {
			return domain.Order{}, domain.ErrInvalidOrder
		}
		o.Items = append(o.Items, domain.Item{Name: i.Name, Quantity: i.Quantity, UnitPriceCents: *i.Price})
	}
	return o, nil
}

func CreateOrder(c application.CreateOrder, sessions *CustomerSessions) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		customerID, err := sessions.customerID(r.Header.Values("Authorization"))
		if errors.Is(err, errAuthenticationUnavailable) {
			Failure(w, http.StatusServiceUnavailable, "authentication_unavailable", "Authentication unavailable.")
			return
		}
		if err != nil {
			w.Header().Set("WWW-Authenticate", "Bearer")
			Failure(w, http.StatusUnauthorized, "invalid_session", "Invalid or expired session.")
			return
		}

		if typ, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || typ != "application/json" {
			Failure(w, 415, "unsupported_media_type", "Use application/json.")
			return
		}
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 65536))
		var large *http.MaxBytesError
		if errors.As(err, &large) {
			Failure(w, 413, "body_too_large", "Request body exceeds 65536 bytes.")
			return
		}
		if err != nil || len(r.Header.Values("Idempotency-Key")) != 1 {
			Failure(w, 400, "invalid_order", "Invalid order or idempotency key.")
			return
		}
		o, err := decode(data)
		if err != nil {
			Failure(w, 400, "invalid_order", "Invalid order or idempotency key.")
			return
		}
		o.CustomerID = customerID

		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
		defer cancel()
		receipt, err := c.Execute(ctx, r.Header.Get("Idempotency-Key"), o)
		switch {
		case errors.Is(err, domain.ErrInvalidOrder):
			Failure(w, 400, "invalid_order", "Invalid order or idempotency key.")
		case errors.Is(err, application.ErrConflict):
			Failure(w, 409, "idempotency_conflict", "This key was already used for a different order.")
		case err != nil:
			Failure(w, 503, "order_unavailable", "Order unavailable. Retry with the same key and payload.")
		default:
			status := http.StatusOK
			if receipt.Created {
				status = http.StatusCreated
			}
			Success(w, status, map[string]any{"id": receipt.ID, "status": receipt.Status, "total_cents": receipt.TotalCents})
		}
	}
}
