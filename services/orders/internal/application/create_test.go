package application

import (
	"context"
	"errors"
	"testing"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

type spy struct {
	calls   int
	total   int64
	receipt Receipt
	err     error
}

func (s *spy) CreateOnce(_ context.Context, _ string, _ domain.Order, total int64) (Receipt, error) {
	s.calls++
	s.total = total
	return s.receipt, s.err
}

func TestCreate(t *testing.T) {
	s := &spy{err: ErrConflict}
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

func TestCreateReturnsStoreResult(t *testing.T) {
	o := domain.Order{
		RestaurantID: "764aae53-aaf1-439b-a204-958d7f868151",
		CustomerName: "Ana",
		Items:        []domain.Item{{Name: "Coffee", Quantity: 2, UnitPriceCents: 350}},
	}
	writeFailure := errors.New("outbox write failed")
	for _, tc := range []struct {
		name    string
		receipt Receipt
		err     error
	}{
		{"new order", Receipt{ID: "order-id", Status: "received", TotalCents: 700, Created: true}, nil},
		{"replayed with current status", Receipt{ID: "order-id", Status: "accepted", TotalCents: 700}, nil},
		{"outbox failure", Receipt{}, writeFailure},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &spy{receipt: tc.receipt, err: tc.err}
			create := CreateOrder{Store: store}

			receipt, err := create.Execute(context.Background(), "key", o)
			if receipt != tc.receipt || !errors.Is(err, tc.err) {
				t.Fatalf("got (%+v, %v), want (%+v, %v)", receipt, err, tc.receipt, tc.err)
			}
			if store.calls != 1 || store.total != 700 {
				t.Fatalf("got %d store calls and total %d, want one call with total 700", store.calls, store.total)
			}
		})
	}
}

func TestCreateDelivery(t *testing.T) {
	for _, tc := range []struct {
		name      string
		change    func(*domain.Delivery)
		wantTotal int64
	}{
		{"delivery fee once", func(*domain.Delivery) {}, 2200},
		{"free delivery", func(d *domain.Delivery) { d.FeeCents = 0 }, 700},
		{"negative fee", func(d *domain.Delivery) { d.FeeCents = -1 }, -1},
		{"fee too large", func(d *domain.Delivery) { d.FeeCents = 100000001 }, -1},
		{"missing street", func(d *domain.Delivery) { d.Street = " " }, -1},
		{"missing number", func(d *domain.Delivery) { d.StreetNumber = "" }, -1},
		{"missing neighborhood", func(d *domain.Delivery) { d.Neighborhood = "" }, -1},
		{"missing city", func(d *domain.Delivery) { d.City = "" }, -1},
		{"invalid state", func(d *domain.Delivery) { d.State = "São Paulo" }, -1},
		{"invalid postal code", func(d *domain.Delivery) { d.PostalCode = "01001" }, -1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			d := domain.Delivery{Street: "Rua das Flores", StreetNumber: "12", Neighborhood: "Centro",
				City: "São Paulo", State: "SP", PostalCode: "01001000", FeeCents: 1500}
			tc.change(&d)
			o := domain.Order{RestaurantID: "764aae53-aaf1-439b-a204-958d7f868151", CustomerName: "Ana",
				Items: []domain.Item{{Name: "Café", Quantity: 2, UnitPriceCents: 350}}, Delivery: &d}
			store := new(spy)
			_, err := (CreateOrder{Store: store}).Execute(context.Background(), "delivery", o)
			if tc.wantTotal < 0 {
				if !errors.Is(err, domain.ErrInvalidOrder) || store.calls != 0 {
					t.Fatalf("invalid delivery: err=%v writes=%d", err, store.calls)
				}
				return
			}
			if err != nil || store.calls != 1 || store.total != tc.wantTotal {
				t.Fatalf("err=%v writes=%d total=%d, want %d", err, store.calls, store.total, tc.wantTotal)
			}
		})
	}
}
