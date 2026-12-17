#!/usr/bin/env bash
set -euo pipefail
: "${TEAM_DB_PASSWORD:?Définir TEAM_DB_PASSWORD pour le profil teams}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'EOSQL'
\getenv password TEAM_DB_PASSWORD
CREATE USER team_user WITH PASSWORD :'password';
CREATE DATABASE team OWNER team_user;
REVOKE ALL ON DATABASE team FROM PUBLIC;
EOSQL
