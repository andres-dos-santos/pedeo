package postgres

import (
	"context"
	"database/sql"
	"errors"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/application"
)

type Outbox struct {
	DB *sql.DB
}

type OutboxEvent = application.Event

func (o Outbox) PendingEvents(ctx context.Context, limit int) ([]OutboxEvent, error) {
	rows, err := o.DB.QueryContext(ctx, `
		SELECT id, order_id, event_type, occurred_at, payload
		FROM public.order_outbox
		WHERE published_at IS NULL
		ORDER BY occurred_at, id
		LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var events []OutboxEvent
	for rows.Next() {
		var event OutboxEvent
		if err := rows.Scan(&event.ID, &event.OrderID, &event.EventType, &event.OccurredAt, &event.Payload); err != nil {
			return nil, err
		}
		events = append(events, event)
	}
	return events, rows.Err()
}

// The poll is only a snapshot. Recheck ownership under a short, per-event lock.
func (o Outbox) WithPending(ctx context.Context, id string, send func(context.Context, OutboxEvent) error) (bool, error) {
	tx, err := o.DB.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	var e OutboxEvent
	err = tx.QueryRowContext(ctx, `
 SELECT id,order_id,event_type,occurred_at,payload FROM public.order_outbox
 WHERE id=$1 AND published_at IS NULL FOR UPDATE SKIP LOCKED`, id).Scan(&e.ID, &e.OrderID, &e.EventType, &e.OccurredAt, &e.Payload)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err = send(ctx, e); err != nil {
		return false, err
	}
	if _, err = tx.ExecContext(ctx, "UPDATE public.order_outbox SET published_at=clock_timestamp() WHERE id=$1", id); err != nil {
		return false, err
	}
	if err = tx.Commit(); err != nil {
		return false, err
	}
	return true, nil
}
