#!/usr/bin/env bash
set -euo pipefail

# Provisions least-privilege integration-test role, isolated test DB, and protected sentinel
# separated from the privileged bootstrap superuser (POSTGRES_USER).

validate_ident() {
  if [[ ! "$1" =~ ^[a-zA-Z_][a-zA-Z0-9_]{0,62}$ ]]; then
    echo "Refusing PostgreSQL init: invalid identifier '$1'." >&2
    exit 1
  fi
}

validate_ident "$POSTGRES_USER"
validate_ident "$SCAMFY_TEST_DB_ROLE"
validate_ident "$SCAMFY_TEST_DB_NAME"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "postgres" \
  -v test_role="$SCAMFY_TEST_DB_ROLE" \
  -v test_password="$SCAMFY_TEST_DB_PASSWORD" \
  -v test_db="$SCAMFY_TEST_DB_NAME" <<-'EOSQL'
  SELECT format('CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT', :'test_role', :'test_password')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'test_role')\gexec
  SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT', :'test_role', :'test_password')
  WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'test_role')\gexec
  SELECT format('CREATE DATABASE %I OWNER %I', :'test_db', :'test_role')
  WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'test_db')\gexec
EOSQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "${SCAMFY_TEST_DB_NAME}" \
  -v bootstrap_user="$POSTGRES_USER" \
  -v test_role="$SCAMFY_TEST_DB_ROLE" \
  -v sentinel_token="$SCAMFY_TEST_DB_SENTINEL" <<-'EOSQL'
  SELECT format('CREATE SCHEMA IF NOT EXISTS scamfy_test_meta AUTHORIZATION %I', :'bootstrap_user')\gexec
  REVOKE ALL ON SCHEMA scamfy_test_meta FROM PUBLIC;
  CREATE TABLE IF NOT EXISTS scamfy_test_meta._scamfy_test_instance_sentinel (
    id INTEGER PRIMARY KEY,
    sentinel_token TEXT NOT NULL,
    provisioned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  SELECT format('ALTER TABLE scamfy_test_meta._scamfy_test_instance_sentinel OWNER TO %I', :'bootstrap_user')\gexec
  REVOKE ALL ON TABLE scamfy_test_meta._scamfy_test_instance_sentinel FROM PUBLIC;
  INSERT INTO scamfy_test_meta._scamfy_test_instance_sentinel (id, sentinel_token)
  VALUES (1, :'sentinel_token')
  ON CONFLICT (id) DO UPDATE SET sentinel_token = EXCLUDED.sentinel_token, provisioned_at = NOW();
  SELECT format('GRANT USAGE ON SCHEMA scamfy_test_meta TO %I', :'test_role')\gexec
  SELECT format('GRANT SELECT ON scamfy_test_meta._scamfy_test_instance_sentinel TO %I', :'test_role')\gexec
EOSQL
