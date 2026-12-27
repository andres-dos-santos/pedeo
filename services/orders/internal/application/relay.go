package application

import (
	"context"
	"time"
)

type Event struct {
	ID         string
	OrderID    string
	EventType  string
	OccurredAt time.Time
	Payload    string
}

type Publisher interface {
	Publish(context.Context, Event) error
}

type Outbox interface {
	// WithPending holds an exclusive claim until the callback returns.
	// Only a successful callback may commit published_at.
	WithPending(context.Context, string, func(context.Context, Event) error) (bool, error)
}

type Relay struct {
	Store  Outbox
	Broker Publisher
}

func (r Relay) Deliver(ctx context.Context, id string) (bool, error) {
	attempt, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	return r.Store.WithPending(attempt, id, r.Broker.Publish)
}
