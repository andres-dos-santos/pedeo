package postgres

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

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
	if err != nil {
		return application.Receipt{}, err
	}

	var delivery any
	if d := o.Delivery; d != nil {
		raw, err := json.Marshal(map[string]any{
			"street": d.Street, "street_number": d.StreetNumber, "neighborhood": d.Neighborhood,
			"city": d.City, "state": d.State, "postal_code": d.PostalCode, "fee_cents": d.FeeCents,
		})
		if err != nil {
			return application.Receipt{}, err
		}
		delivery = string(raw)
	}

	tx, err := s.DB.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return application.Receipt{}, err
	}
	defer tx.Rollback()

	args := []any{o.RestaurantID, key, o.CustomerID, o.CustomerName, o.Notes, string(data), total, delivery}
	var r application.Receipt
	err = tx.QueryRowContext(ctx, `
 INSERT INTO public.orders (restaurant_id,idempotency_key,customer_id,customer_name,notes,items,total_cents,delivery)
 VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8::jsonb)
 ON CONFLICT (restaurant_id,idempotency_key) DO NOTHING
 RETURNING id,status,total_cents`, args...).Scan(&r.ID, &r.Status, &r.TotalCents)
	if errors.Is(err, sql.ErrNoRows) {
		return findReplay(ctx, tx, args)
	}
	if err != nil {
		return application.Receipt{}, fmt.Errorf("insert order: %w", err)
	}

	var eventID string
	err = tx.QueryRowContext(ctx, `
 INSERT INTO public.order_outbox (order_id, event_type, payload, occurred_at)
 SELECT id, 'order.created.v1', jsonb_build_object(
     'order_id', id, 'restaurant_id', restaurant_id, 'status', status, 'total_cents', total_cents
 ), created_at
 FROM public.orders WHERE id = $1
 RETURNING id`, r.ID).Scan(&eventID)
	if err != nil {
		return application.Receipt{}, fmt.Errorf("insert order creation event: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return application.Receipt{}, fmt.Errorf("commit order and creation event: %w", err)
	}
	r.Created = true
	return r, nil
}

func findReplay(ctx context.Context, tx *sql.Tx, args []any) (application.Receipt, error) {
	// A separate statement sees the winning insert after a concurrent commit.
	// Replays never update the order or fire its updated_at trigger.
	var r application.Receipt
	var same bool
	err := tx.QueryRowContext(ctx, `
 SELECT id,status,total_cents,
        customer_id IS NOT DISTINCT FROM $3::uuid AND customer_name=$4
        AND notes IS NOT DISTINCT FROM $5::text AND items=$6::jsonb AND total_cents=$7
        AND delivery IS NOT DISTINCT FROM $8::jsonb
 FROM public.orders WHERE restaurant_id=$1 AND idempotency_key=$2`, args...).Scan(&r.ID, &r.Status, &r.TotalCents, &same)
	if err != nil {
		return application.Receipt{}, err
	}
	if !same {
		return application.Receipt{}, application.ErrConflict
	}
	return r, nil
}
