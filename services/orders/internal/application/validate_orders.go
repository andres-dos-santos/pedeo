package application

import (
	"errors"
	"fmt"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

func ValidateOrders(items []domain.OrderItem) error {
	if len(items) == 0 {
		return errors.New("orders must be a non-empty array")
	}

	for index, item := range items {
		if err := item.Validate(); err != nil {
			return fmt.Errorf("item %d: %w", index+1, err)
		}
	}

	return nil
}
