package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/adapters/out/postgres"
)

const pollInterval = time.Second

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := postgres.Open(ctx)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	outbox := postgres.Outbox{DB: db}
	ticker := time.NewTicker(pollInterval)
	defer ticker.Stop()

	log.Printf("Polling order_outbox every %s", pollInterval)
	poll(ctx, ticker.C, outbox.HasPending, log.Default())
}

func poll(ctx context.Context, ticks <-chan time.Time, check func(context.Context) (bool, error), logger *log.Logger) {
	var known, previous bool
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
		pending, err := check(queryCtx)
		cancel()
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			logger.Printf("Outbox poll failed: %v", err)
			known = false
			continue
		}
		if !known || pending != previous {
			logger.Printf("Outbox pending=%t", pending)
			known, previous = true, pending
		}
	}
}
