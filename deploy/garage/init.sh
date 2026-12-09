#!/usr/bin/env bash
# SCRUM-145 : initialise Garage en local (disposition, espaces, clé limitée à ces deux espaces).
# Les secrets viennent de deploy/.env et ne sont jamais affichés.
set -euo pipefail
export MSYS_NO_PATHCONV=1   # Git Bash ne doit pas transformer /garage en chemin Windows
cd "$(dirname "$0")/.."

g() { docker compose exec -T garage /garage "$@"; }
val() { grep "^$1=" .env | cut -d= -f2-; }

NODE=$(g status | awk '/HEALTHY NODES/{f=1;next} f && $1!="ID" && NF{print $1; exit}')
[ -n "$NODE" ] || { echo "Nœud Garage introuvable"; exit 1; }

# Disposition du stockage (premier démarrage seulement)
g layout assign -z dc1 -c 1G "$NODE" && g layout apply --version 1 || echo "Disposition déjà appliquée ?"

# Les deux espaces
for b in terrains-photos terrains-patentes; do
  g bucket create "$b" || echo "$b existe déjà ?"
done

# Clé de venue-service, limitée à ces deux espaces (lecture, écriture, suppression)
g key import --yes -n venue-service "$(val GARAGE_VENUE_KEY_ID)" "$(val GARAGE_VENUE_SECRET)" || echo "Clé déjà importée ?"
for b in terrains-photos terrains-patentes; do
  g bucket allow --read --write --owner "$b" --key venue-service
done

g bucket list
g key info venue-service
