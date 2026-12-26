#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
set -C
if [ -e .env ]; then
  echo "Keeping existing services/.env. Check required keys in README.md."
  exit 0
fi
command -v openssl >/dev/null
for key in POSTGRES_PASSWORD ORDERS_PASSWORD MESSAGES_PASSWORD USERS_PASSWORD; do
  password=$(openssl rand -hex 24)
  printf '%s=%s\n' "$key" "$password"
done > .env
