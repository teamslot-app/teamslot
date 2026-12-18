#!/usr/bin/env bash
set -euo pipefail
: "${REVIEW_DB_PASSWORD:?Définir REVIEW_DB_PASSWORD pour le profil review}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'EOSQL'
\getenv password REVIEW_DB_PASSWORD
CREATE USER review_user WITH PASSWORD :'password';
CREATE DATABASE review OWNER review_user;
REVOKE ALL ON DATABASE review FROM PUBLIC;
EOSQL
