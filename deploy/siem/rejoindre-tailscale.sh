#!/bin/sh
# SCRUM-159 : enrôlement initial par Aya avec Azure Managed Run Command.
set -eu
: "${TS_AUTHKEY:?paramètre protégé TS_AUTHKEY requis}"

# Conserver la clé en mémoire shell pendant l'installation, hors de l'environnement.
auth_key=$TS_AUTHKEY
unset TS_AUTHKEY
cloud-init status --wait
install -d -m 0755 /usr/share/keyrings
curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.noarmor.gpg -o /usr/share/keyrings/tailscale-archive-keyring.gpg
curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.tailscale-keyring.list -o /etc/apt/sources.list.d/tailscale.list
apt-get update -q
apt-get install -y -q tailscale

# Le fichier dans /run évite de passer la clé dans les arguments de tailscale.
umask 077
key_file=$(mktemp /run/teamslot-tailscale.XXXXXX)
trap 'rm -f "$key_file"' EXIT
printf '%s' "$auth_key" > "$key_file"
unset auth_key
tailscale up --auth-key="file:$key_file" --hostname=teamslot-siem --ssh --timeout=60s
tailscale status --self --peers=false
