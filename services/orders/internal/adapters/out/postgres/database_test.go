package postgres

import (
	"context"
	"strings"
	"testing"
)

func TestConfig(t *testing.T) {
	env := map[string]string{
		"PGHOST": "postgres", "PGPORT": "5432", "PGDATABASE": "test",
		"PGUSER": "app", "PGPASSWORD": "fake",
	}
	get := func(key string) string { return env[key] }
	if err := validateConfig(get); err != nil {
		t.Fatal(err)
	}
	for key, value := range env {
		env[key] = ""
		if err := validateConfig(get); err == nil || !strings.Contains(err.Error(), key) {
			t.Errorf("expected missing %s, got %v", key, err)
		}
		env[key] = value
		t.Setenv(key, value)
	}
	for _, port := range []string{"0", "65536", "abc", "1.5"} {
		env["PGPORT"] = port
		if validateConfig(get) == nil {
			t.Errorf("accepted invalid port %q", port)
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if db, err := Open(ctx); err == nil || db != nil {
		t.Fatal("canceled startup must not return a pool")
	}
}
