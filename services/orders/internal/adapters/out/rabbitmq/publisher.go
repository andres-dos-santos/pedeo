package rabbitmq

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"sync"
	"time"

	"github.com/andres-dos-santos/pedeo/services/orders/internal/application"
	amqp "github.com/rabbitmq/amqp091-go"
)

// Serialize sends so exactly one mandatory publication owns both listeners.
type Publisher struct {
	mu       sync.Mutex
	ch       *amqp.Channel
	socket   net.Conn
	confirms <-chan amqp.Confirmation
	returns  <-chan amqp.Return
}

func (p *Publisher) install(ch *amqp.Channel, socket net.Conn) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.ch, p.socket = ch, socket
	p.confirms = ch.NotifyPublish(make(chan amqp.Confirmation, 1))
	p.returns = ch.NotifyReturn(make(chan amqp.Return, 1))
}

func (p *Publisher) reset() {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.ch = nil
}

func (p *Publisher) Publish(ctx context.Context, e application.Event) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.ch == nil {
		return amqp.ErrClosed
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	body, err := json.Marshal(struct {
		ID      string          `json:"event_id"`
		Type    string          `json:"event_type"`
		At      time.Time       `json:"occurred_at"`
		Payload json.RawMessage `json:"payload"`
	}{e.ID, e.EventType, e.OccurredAt.UTC(), json.RawMessage(e.Payload)})
	if err != nil {
		return err
	}
	// The AMQP library does not interrupt a blocked socket write on cancellation.
	socket := p.socket
	stop := context.AfterFunc(ctx, func() { socket.Close() })
	defer stop()
	err = p.ch.PublishWithContext(ctx, "orders.events", e.EventType, true, false, amqp.Publishing{
		MessageId: e.ID, Type: e.EventType, Timestamp: e.OccurredAt, ContentType: "application/json",
		DeliveryMode: amqp.Persistent, Body: body,
	})
	if err == nil {
		err = confirmed(ctx, p.confirms, p.returns)
	}
	if err != nil {
		// Retire uncertain sessions so a late confirm cannot satisfy another send.
		p.ch = nil
		socket.Close()
	}
	return err
}

func confirmed(ctx context.Context, confirms <-chan amqp.Confirmation, returns <-chan amqp.Return) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case ack, ok := <-confirms:
		if !ok || !ack.Ack {
			return errors.New("publication not confirmed")
		}
	}
	// RabbitMQ sends basic.return before basic.ack on the same channel.
	select {
	case ret, ok := <-returns:
		if !ok {
			return amqp.ErrClosed
		}
		return fmt.Errorf("unroutable publication: %d", ret.ReplyCode)
	default:
		return ctx.Err()
	}
}
