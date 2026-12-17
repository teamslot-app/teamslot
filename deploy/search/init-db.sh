#!/usr/bin/env bash
set -euo pipefail
: "${SEARCH_DB_PASSWORD:?Définir SEARCH_DB_PASSWORD pour le profil search}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'EOSQL'
\getenv password SEARCH_DB_PASSWORD
CREATE USER search_user WITH PASSWORD :'password';
CREATE DATABASE search OWNER search_user;
REVOKE ALL ON DATABASE search FROM PUBLIC;
EOSQL
