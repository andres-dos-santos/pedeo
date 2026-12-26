package application

import (
	"context"
	"errors"
	"regexp"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

var ErrConflict = errors.New("idempotency key reused with different order")
var validKey = regexp.MustCompile("^[A-Za-z0-9._:-]{1,128}$")

type Receipt struct {
	ID         string
	Status     string
	TotalCents int64
	Created    bool
}

type Store interface {
	// CreateOnce commits the order and its creation event together, or returns the current receipt of a matching order.
	CreateOnce(context.Context, string, domain.Order, int64) (Receipt, error)
}

type CreateOrder struct{ Store Store }

func (c CreateOrder) Execute(ctx context.Context, key string, o domain.Order) (Receipt, error) {
	if !validKey.MatchString(key) {
		return Receipt{}, domain.ErrInvalidOrder
	}
	total, err := o.Total()
	if err != nil {
		return Receipt{}, err
	}
	return c.Store.CreateOnce(ctx, key, o, total)
}
