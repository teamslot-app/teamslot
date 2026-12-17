#!/usr/bin/env bash
set -euo pipefail
: "${MESSAGING_DB_PASSWORD:?Définir MESSAGING_DB_PASSWORD pour le profil chat}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'EOSQL'
\getenv password MESSAGING_DB_PASSWORD
CREATE USER messaging_user WITH PASSWORD :'password';
CREATE DATABASE messaging OWNER messaging_user;
REVOKE ALL ON DATABASE messaging FROM PUBLIC;
EOSQL
