package rabbitmq

import (
	"context"
	"errors"
	"io"
	"log"
	"net"
	"testing"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

func TestMaintainRetriesAndClosesSessions(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	attempts, closed := 0, 0
	connect := func(context.Context) (session, error) {
		attempts++
		switch attempts {
		case 1:
			return session{}, errors.New("broker offline")
		case 2:
			lost := make(chan *amqp.Error, 1)
			lost <- amqp.ErrClosed
			return session{closed: lost, close: func() { closed++ }}, nil
		case 3:
			if closed != 1 {
				t.Fatal("previous session still open")
			}
			cancel()
			return session{close: func() { closed++ }}, nil
		default:
			t.Fatal("reconnected after shutdown")
			return session{}, nil
		}
	}
	maintain(ctx, connect, log.New(io.Discard, "", 0), 0)
	if attempts != 3 || closed != 2 {
		t.Fatalf("attempts=%d closed=%d", attempts, closed)
	}
}

func TestShutdownInterruptsStalledHandshake(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan struct{})
	go func() {
		defer close(done)
		Config{Address: listener.Addr().String()}.Run(ctx, log.New(io.Discard, "", 0))
	}()
	if err := listener.(*net.TCPListener).SetDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	conn, err := listener.Accept()
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if err := conn.SetReadDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	if _, err := io.ReadFull(conn, make([]byte, 8)); err != nil {
		t.Fatal(err)
	}
	cancel()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("worker did not stop during handshake")
	}
}
