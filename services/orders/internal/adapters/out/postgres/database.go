package postgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"strconv"
	"time"

	_ "github.com/lib/pq"
)

func validateConfig(getenv func(string) string) error {
	for _, key := range []string{"PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"} {
		if getenv(key) == "" {
			return fmt.Errorf("missing %s", key)
		}
	}
	port, err := strconv.Atoi(getenv("PGPORT"))
	if err != nil || port < 1 || port > 65535 {
		return errors.New("invalid PGPORT")
	}
	return nil
}

func Open(ctx context.Context) (*sql.DB, error) {
	if err := validateConfig(os.Getenv); err != nil {
		return nil, err
	}
	// lib/pq reads connection settings directly from the PG* environment.
	db, err := sql.Open("postgres", "connect_timeout=5")
	if err != nil {
		return nil, errors.New("invalid PostgreSQL configuration")
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(2)
	db.SetConnMaxIdleTime(30 * time.Second)

	probe, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	if err := db.PingContext(probe); err != nil {
		db.Close()
		return nil, errors.New("PostgreSQL startup check failed")
	}
	return db, nil
}
