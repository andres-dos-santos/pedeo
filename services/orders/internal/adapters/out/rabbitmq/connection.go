package rabbitmq

import (
	"context"
	"log"
	"net"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

type Config struct {
	Publisher *Publisher
	Address   string
	User      string
	Password  string
}

// Run maintains one AMQP session independently of outbox polling.
func (c Config) Run(ctx context.Context, logger *log.Logger) {
	maintain(ctx, c.connect, logger, time.Second)
}

type session struct {
	closed <-chan *amqp.Error
	close  func()
}

func maintain(ctx context.Context, connect func(context.Context) (session, error), logger *log.Logger, delay time.Duration) {
	for ctx.Err() == nil {
		s, err := connect(ctx)
		if err == nil {
			logger.Print("RabbitMQ connected, channel ready")
			select {
			case <-ctx.Done():
			case reason := <-s.closed:
				if reason != nil {
					err = reason
				} else {
					err = amqp.ErrClosed
				}
			}
			s.close()
		}
		if ctx.Err() != nil {
			return
		}
		logger.Printf("RabbitMQ unavailable (%v), reconnecting in %s", err, delay)
		select {
		case <-ctx.Done():
			return
		case <-time.After(delay):
		}
	}
}

func (c Config) connect(ctx context.Context) (session, error) {
	setup, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	socket, err := new(net.Dialer).DialContext(setup, "tcp", c.Address)
	if err != nil {
		return session{}, err
	}

	// Bound both AMQP authentication and channel opening, including during shutdown.
	abort := context.AfterFunc(setup, func() { socket.Close() })
	defer abort()
	conn, err := amqp.Open(socket, amqp.Config{
		SASL:      []amqp.Authentication{&amqp.PlainAuth{Username: c.User, Password: c.Password}},
		Vhost:     "/",
		Locale:    "en_US",
		Heartbeat: 10 * time.Second,
	})
	if err != nil {
		socket.Close()
		return session{}, err
	}
	ch, err := conn.Channel()
	if err != nil {
		socket.Close()
		return session{}, err
	}

	if err := ch.Confirm(false); err != nil {
		socket.Close()
		return session{}, err
	}
	if c.Publisher != nil {
		c.Publisher.install(ch, socket)
	}
	// A connection failure also closes its channels.
	return session{
		closed: ch.NotifyClose(make(chan *amqp.Error, 1)),
		close: func() {
			if c.Publisher != nil {
				c.Publisher.reset()
			}
			// Closing the connection closes all channels in the same handshake.
			_ = conn.CloseDeadline(time.Now().Add(2 * time.Second))
		},
	}, nil
}
