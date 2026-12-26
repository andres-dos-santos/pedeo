package main

import (
	"bytes"
	"context"
	"errors"
	"log"
	"testing"
	"time"
)

func TestPoll(t *testing.T) {
	ticks := make(chan time.Time, 5)
	for i := 0; i < cap(ticks); i++ {
		ticks <- time.Time{}
	}
	close(ticks)

	var output bytes.Buffer
	calls := 0
	check := func(ctx context.Context) (bool, error) {
		if _, ok := ctx.Deadline(); !ok {
			t.Fatal("missing query deadline")
		}
		calls++
		if calls == 2 {
			return false, errors.New("database unavailable")
		}
		return calls == 3 || calls == 4, nil
	}
	poll(context.Background(), ticks, check, log.New(&output, "", 0))
	want := "Outbox pending=false\nOutbox poll failed: database unavailable\nOutbox pending=true\nOutbox pending=true\nOutbox pending=false\n"
	if calls != 5 || output.String() != want {
		t.Fatalf("calls=%d log=%q", calls, output.String())
	}
}

func TestCanceledWorkerDoesNotPoll(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	ticks := make(chan time.Time, 1)
	ticks <- time.Time{}
	poll(ctx, ticks, func(context.Context) (bool, error) {
		t.Fatal("unexpected poll after shutdown")
		return false, nil
	}, log.Default())
}
