package application

import (
	"context"
	"errors"
	"testing"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

type spy struct {
	calls int
	total int64
}

func (s *spy) CreateOnce(_ context.Context, _ string, _ domain.Order, total int64) (Receipt, error) {
	s.calls++
	s.total = total
	return Receipt{}, ErrConflict
}

func TestCreate(t *testing.T) {
	s := new(spy)
	c := CreateOrder{Store: s}
	o := domain.Order{RestaurantID: "764aae53-aaf1-439b-a204-958d7f868151", CustomerName: "Ana",
		Items: []domain.Item{{Name: "Coffee", Quantity: 2, UnitPriceCents: 350}, {Name: "Tea", Quantity: 1, UnitPriceCents: 100}}}
	_, err := c.Execute(context.Background(), "key", o)
	if !errors.Is(err, ErrConflict) || s.total != 800 || s.calls != 1 {
		t.Fatal("incorrect total or lost conflict")
	}
	for _, key := range []string{"", "a b"} {
		if _, err = c.Execute(context.Background(), key, o); !errors.Is(err, domain.ErrInvalidOrder) {
			t.Fatal("invalid key accepted")
		}
	}
	for _, item := range []domain.Item{
		{Name: " ", Quantity: 1}, {Name: "Tea", Quantity: 0}, {Name: "Tea", Quantity: 1, UnitPriceCents: -1},
		{Name: "Tea", Quantity: 1001}, {Name: "Tea", Quantity: 1, UnitPriceCents: 100000001},
	} {
		o.Items = []domain.Item{item}
		if _, err = c.Execute(context.Background(), "key", o); !errors.Is(err, domain.ErrInvalidOrder) {
			t.Fatal("invalid item accepted")
		}
	}
	if s.calls != 1 {
		t.Fatal("invalid requests reached persistence")
	}
}
