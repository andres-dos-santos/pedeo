package httpapi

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

func ValidateOrders(validateOrders func([]domain.OrderItem) error) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()

		var request []orderItem

		if err := decoder.Decode(&request); err != nil ||
			decoder.Decode(new(json.RawMessage)) != io.EOF {
			Failure(w, http.StatusBadRequest, "invalid_order_items", "request body must be a JSON array of order items")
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
			Failure(w, http.StatusBadRequest, "invalid_order_items", err.Error())
			return
		}

		Success(w, http.StatusOK, request)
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
