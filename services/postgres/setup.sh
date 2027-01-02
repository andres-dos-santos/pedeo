#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
set -C

if [ ! -e .env ]; then
  command -v openssl >/dev/null
  for key in POSTGRES_PASSWORD ORDERS_PASSWORD MESSAGES_PASSWORD USERS_PASSWORD; do
    password=$(openssl rand -hex 24)
    printf '%s=%s\n' "$key" "$password"
  done > .env
fi

# Upgrade existing local environments without rotating credentials.
has_key() {
  grep -Eq "^[[:space:]]*(export[[:space:]]+)?$1[[:space:]]*=" .env
}

if ! has_key STORE_PASSWORD; then
  password=$(openssl rand -hex 24)
  printf '\nSTORE_PASSWORD=%s\n' "$password" >> .env
fi

if ! has_key RABBITMQ_DEFAULT_USER; then
  printf '\nRABBITMQ_DEFAULT_USER=pedeo\n' >> .env
fi
if ! has_key RABBITMQ_DEFAULT_PASS; then
  password=$(openssl rand -hex 24)
  printf '\nRABBITMQ_DEFAULT_PASS=%s\n' "$password" >> .env
fi
