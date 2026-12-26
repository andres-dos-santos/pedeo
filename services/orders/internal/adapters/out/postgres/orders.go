package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/application"
	"github.com/andres-dos-santos/pedeo/services/orders/internal/domain"
)

type Orders struct{ DB *sql.DB }

type storedItem struct {
	Name           string `json:"name"`
	Quantity       int64  `json:"quantity"`
	UnitPriceCents int64  `json:"unit_price_cents"`
}

func (s Orders) CreateOnce(ctx context.Context, key string, o domain.Order, total int64) (application.Receipt, error) {
	items := make([]storedItem, len(o.Items))
	for i, item := range o.Items {
		items[i] = storedItem(item)
	}
	data, err := json.Marshal(items)
	var r application.Receipt
	if err != nil {
		return r, err
	}
	args := []any{o.RestaurantID, key, o.CustomerID, o.CustomerName, o.Notes, string(data), total}
	err = s.DB.QueryRowContext(ctx, `
 INSERT INTO public.orders (restaurant_id,idempotency_key,customer_id,customer_name,notes,items,total_cents)
 VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)
 ON CONFLICT (restaurant_id,idempotency_key) DO NOTHING
 RETURNING id,status,total_cents`, args...).Scan(&r.ID, &r.Status, &r.TotalCents)
	if !errors.Is(err, sql.ErrNoRows) {
		r.Created = err == nil
		return r, err
	}

	// A separate statement sees the winning insert after a concurrent commit.
	// Replays never update the order or fire its updated_at trigger.
	var same bool
	err = s.DB.QueryRowContext(ctx, `
 SELECT id,status,total_cents,
        customer_id IS NOT DISTINCT FROM $3::uuid AND customer_name=$4
        AND notes IS NOT DISTINCT FROM $5::text AND items=$6::jsonb AND total_cents=$7
 FROM public.orders WHERE restaurant_id=$1 AND idempotency_key=$2`, args...).Scan(&r.ID, &r.Status, &r.TotalCents, &same)
	if err != nil {
		return application.Receipt{}, err
	}
	if !same {
		return application.Receipt{}, application.ErrConflict
	}
	return r, nil
}
