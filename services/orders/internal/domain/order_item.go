package domain

import (
	"errors"
	"math/big"
	"strings"
)

type OrderItem struct {
	ProductID string
	Quantity  int64
	UnitPrice *big.Rat
	Total     *big.Rat
}

func (item OrderItem) Validate() error {
	if strings.TrimSpace(item.ProductID) == "" {
		return errors.New("productId must be a non-blank string")
	}
	if item.Quantity < 1 {
		return errors.New("quantity must be a positive integer")
	}

	if !validAmount(item.UnitPrice) {
		return errors.New("unitPrice must be a nonnegative number with at most two decimal places")
	}
	if !validAmount(item.Total) {
		return errors.New("total must be a nonnegative number with at most two decimal places")
	}

	expectedTotal := new(big.Rat).Mul(item.UnitPrice, new(big.Rat).SetInt64(item.Quantity))
	if item.Total.Cmp(expectedTotal) != 0 {
		return errors.New("total must equal quantity multiplied by unitPrice")
	}

	return nil
}

func validAmount(amount *big.Rat) bool {
	return amount != nil && amount.Sign() >= 0 &&
		new(big.Rat).Mul(amount, big.NewRat(100, 1)).IsInt()
}
