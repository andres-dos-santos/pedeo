#!/bin/sh
set -eu
cd "$(dirname "$0")"

unformatted=$(gofmt -l .)
if [ -n "$unformatted" ]; then
  printf 'Run gofmt -w on these files:\n%s\n' "$unformatted" >&2
  exit 1
fi

go vet ./...
