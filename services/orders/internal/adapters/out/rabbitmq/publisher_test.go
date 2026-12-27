package rabbitmq

import (
	"context"
	amqp "github.com/rabbitmq/amqp091-go"
	"testing"
)

func TestConfirmationRequiresRouting(t *testing.T) {
	for _, tt := range []struct {
		name                                     string
		ack, returned, closed, canceled, success bool
	}{
		{name: "routed", ack: true, success: true},
		{name: "positive confirm after return", ack: true, returned: true},
		{name: "negative confirm"},
		{name: "lost connection", closed: true},
		{name: "timeout", canceled: true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			confirms := make(chan amqp.Confirmation, 1)
			returns := make(chan amqp.Return, 1)
			if tt.returned {
				returns <- amqp.Return{ReplyCode: 312}
			}
			switch {
			case tt.closed:
				close(confirms)
			case tt.canceled:
				cancel()
			default:
				confirms <- amqp.Confirmation{Ack: tt.ack}
			}
			if err := confirmed(ctx, confirms, returns); (err == nil) != tt.success {
				t.Fatalf("unexpected result %v", err)
			}
		})
	}
}
