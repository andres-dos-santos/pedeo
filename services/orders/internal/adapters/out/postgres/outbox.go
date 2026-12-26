package postgres

import (
	"context"
	"database/sql"
)

type Outbox struct {
	DB *sql.DB
}

func (o Outbox) HasPending(ctx context.Context) (bool, error) {
	var pending bool
	err := o.DB.QueryRowContext(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM public.order_outbox WHERE published_at IS NULL
		)`).Scan(&pending)
	return pending, err
}
