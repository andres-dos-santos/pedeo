package ordershttp

import (
	"bytes"
	"encoding/json"
	"io"
	"math/big"
	"net/http"
	"strconv"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

type orderItem struct {
	ProductID string          `json:"productId"`
	Quantity  int64           `json:"quantity"`
	UnitPrice json.RawMessage `json:"unitPrice"`
	Total     json.RawMessage `json:"total"`
}

func CreateOrders(validateOrders func([]domain.OrderItem) error) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request []orderItem

		w.Header().Set("Content-Type", "application/json")

		if err := decoder.Decode(&request); err != nil ||
			decoder.Decode(new(json.RawMessage)) != io.EOF {
			writeBadRequest(w, "request body must be a JSON array of order items")
			return
		}

		items := make([]domain.OrderItem, len(request))
		for index, item := range request {
			items[index] = domain.OrderItem{
				ProductID: item.ProductID,
				Quantity:  item.Quantity,
				UnitPrice: parseAmount(item.UnitPrice),
				Total:     parseAmount(item.Total),
			}
		}

		if err := validateOrders(items); err != nil {
			writeBadRequest(w, err.Error())
			return
		}

		json.NewEncoder(w).Encode(request)
	}
}

func parseAmount(raw json.RawMessage) *big.Rat {
	// Limit the size of numbers passed to exact arithmetic, including exponent notation.
	const maxNumberLength = 64

	if len(raw) > maxNumberLength {
		return nil
	}

	if index := bytes.IndexAny(raw, "eE"); index >= 0 {
		exponent, err := strconv.Atoi(string(raw[index+1:]))
		if err != nil || exponent < -maxNumberLength || exponent > maxNumberLength {
			return nil
		}
	}

	amount, _ := new(big.Rat).SetString(string(raw))
	return amount
}

func writeBadRequest(w http.ResponseWriter, message string) {
	w.WriteHeader(http.StatusBadRequest)
	json.NewEncoder(w).Encode(map[string]string{"error": message})
}
