package postgres

import (
	"context"
	"database/sql"
	"time"
)

type Outbox struct {
	DB *sql.DB
}

type OutboxEvent struct {
	ID         string
	OrderID    string
	EventType  string
	OccurredAt time.Time
	Payload    string
}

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
