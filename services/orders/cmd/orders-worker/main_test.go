package main

import (
	"bytes"
	"context"
	"errors"
	"log"
	"testing"
	"time"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/adapters/out/postgres"
)

func TestPoll(t *testing.T) {
	ticks := make(chan time.Time, 5)
	for i := 0; i < cap(ticks); i++ {
		ticks <- time.Time{}
	}
	close(ticks)

	events := []postgres.OutboxEvent{
		{
			ID:         "event-1",
			OrderID:    "order-1",
			EventType:  "order.created.v1",
			OccurredAt: time.Date(2026, 12, 26, 12, 0, 0, 123000000, time.FixedZone("BRT", -3*60*60)),
			Payload:    `{"order_id":"order-1","restaurant_id":"restaurant-1","status":"received","total_cents":700}`,
		},
		{
			ID:         "event-2",
			OrderID:    "order-2",
			EventType:  "order.created.v1",
			OccurredAt: time.Date(2026, 12, 26, 15, 1, 0, 0, time.UTC),
			Payload:    `{"order_id":"order-2","restaurant_id":"restaurant-2","status":"received","total_cents":1500}`,
		},
	}

	var output bytes.Buffer
	calls := 0
	readEvents := func(ctx context.Context, limit int) ([]postgres.OutboxEvent, error) {
		if _, ok := ctx.Deadline(); !ok {
			t.Fatal("missing query deadline")
		}
		if limit != 10 {
			t.Fatalf("read limit = %d, want 10", limit)
		}
		calls++
		switch calls {
		case 2:
			return nil, errors.New("database unavailable")
		case 3, 4:
			return events, nil
		default:
			return nil, nil
		}
	}
	poll(context.Background(), ticks, readEvents, log.New(&output, "", 0))

	wantEvents := `Outbox pending=true event_id=event-1 order_id=order-1 event_type="order.created.v1" occurred_at=2026-12-26T15:00:00.123Z payload={"order_id":"order-1","restaurant_id":"restaurant-1","status":"received","total_cents":700}
Outbox pending=true event_id=event-2 order_id=order-2 event_type="order.created.v1" occurred_at=2026-12-26T15:01:00Z payload={"order_id":"order-2","restaurant_id":"restaurant-2","status":"received","total_cents":1500}
`
	want := "Outbox pending=false\nOutbox poll failed: database unavailable\n" + wantEvents + wantEvents + "Outbox pending=false\n"
	if calls != 5 || output.String() != want {
		t.Fatalf("calls=%d log=%q", calls, output.String())
	}
}

func TestCanceledWorkerDoesNotPoll(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	ticks := make(chan time.Time, 1)
	ticks <- time.Time{}
	poll(ctx, ticks, func(context.Context, int) ([]postgres.OutboxEvent, error) {
		t.Fatal("unexpected poll after shutdown")
		return nil, nil
	}, log.Default())
}
