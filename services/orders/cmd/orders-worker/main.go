package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/adapters/out/postgres"
	"github.com/andres-dos-santos/pedeo/services/orders/internal/adapters/out/rabbitmq"
)

const (
	pollInterval  = time.Second
	eventLogLimit = 10
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	broker := rabbitmq.Config{
		Address:  os.Getenv("RABBITMQ_ADDRESS"),
		User:     os.Getenv("RABBITMQ_DEFAULT_USER"),
		Password: os.Getenv("RABBITMQ_DEFAULT_PASS"),
	}
	if broker.Address == "" || broker.User == "" || broker.Password == "" {
		log.Fatal("RABBITMQ_ADDRESS, RABBITMQ_DEFAULT_USER and RABBITMQ_DEFAULT_PASS are required")
	}

	db, err := postgres.Open(ctx)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		broker.Run(ctx, log.Default())
	}()

	outbox := postgres.Outbox{DB: db}
	ticker := time.NewTicker(pollInterval)
	defer ticker.Stop()

	log.Printf("Polling order_outbox every %s (up to %d pending events per poll)", pollInterval, eventLogLimit)
	poll(ctx, ticker.C, outbox.PendingEvents, log.Default())
	stop()
	wg.Wait()
}

func poll(ctx context.Context, ticks <-chan time.Time, readEvents func(context.Context, int) ([]postgres.OutboxEvent, error), logger *log.Logger) {
	for {
		select {
		case <-ctx.Done():
			return
		case _, ok := <-ticks:
			if !ok || ctx.Err() != nil {
				return
			}
		}

		queryCtx, cancel := context.WithTimeout(ctx, pollInterval)
		events, err := readEvents(queryCtx, eventLogLimit)
		cancel()
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			logger.Printf("Outbox poll failed: %v", err)
			continue
		}
		if len(events) == 0 {
			logger.Print("Outbox pending=false")
			continue
		}

		for _, event := range events {
			logger.Printf("Outbox pending=true event_id=%s order_id=%s event_type=%q occurred_at=%s payload=%s",
				event.ID, event.OrderID, event.EventType, event.OccurredAt.UTC().Format(time.RFC3339Nano), event.Payload)
		}
	}
}
