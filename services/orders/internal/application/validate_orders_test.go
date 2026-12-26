package application

import (
	"math/big"
	"testing"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

func TestValidateOrdersRejectsEmptyBatch(t *testing.T) {
	err := ValidateOrders(nil)

	if err == nil || err.Error() != "orders must be a non-empty array" {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestValidateOrdersReportsInvalidItemPosition(t *testing.T) {
	err := ValidateOrders([]domain.OrderItem{
		{ProductID: "prod-001", Quantity: 3, UnitPrice: big.NewRat(1, 10), Total: big.NewRat(3, 10)},
		{ProductID: "prod-002", Quantity: 2, UnitPrice: big.NewRat(1, 1), Total: big.NewRat(1, 1)},
	})

	if err == nil || err.Error() != "item 2: total must equal quantity multiplied by unitPrice" {
		t.Fatalf("unexpected error: %v", err)
	}
}
