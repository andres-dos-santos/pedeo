package domain

import (
	"math/big"
	"testing"
)

func TestOrderItemValidate(t *testing.T) {
	tests := []struct {
		name      string
		productID string
		quantity  int64
		unitPrice string
		total     string
		wantError string
	}{
		{"exact decimal total", "prod-001", 3, "0.10", "0.30", ""},
		{"free item", "prod-001", 1, "0", "0", ""},
		{"blank product ID", "  ", 1, "1", "1", "productId must be a non-blank string"},
		{"zero quantity", "prod-001", 0, "1", "0", "quantity must be a positive integer"},
		{"negative quantity", "prod-001", -1, "1", "1", "quantity must be a positive integer"},
		{"missing unit price", "prod-001", 1, "", "0", "unitPrice must be a nonnegative number with at most two decimal places"},
		{"negative unit price", "prod-001", 1, "-1", "0", "unitPrice must be a nonnegative number with at most two decimal places"},
		{"excess unit price precision", "prod-001", 1, "0.001", "0.01", "unitPrice must be a nonnegative number with at most two decimal places"},
		{"missing total", "prod-001", 1, "0", "", "total must be a nonnegative number with at most two decimal places"},
		{"negative total", "prod-001", 1, "1", "-1", "total must be a nonnegative number with at most two decimal places"},
		{"excess total precision", "prod-001", 1, "0.01", "0.011", "total must be a nonnegative number with at most two decimal places"},
		{"incorrect total", "prod-001", 3, "0.10", "0.31", "total must equal quantity multiplied by unitPrice"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			unitPrice, _ := new(big.Rat).SetString(tt.unitPrice)
			total, _ := new(big.Rat).SetString(tt.total)
			item := OrderItem{ProductID: tt.productID, Quantity: tt.quantity, UnitPrice: unitPrice, Total: total}

			err := item.Validate()

			if tt.wantError == "" {
				if err != nil {
					t.Fatalf("valid item was rejected: %v", err)
				}
				return
			}

			if err == nil || err.Error() != tt.wantError {
				t.Fatalf("got %v, want %q", err, tt.wantError)
			}
		})
	}
}
