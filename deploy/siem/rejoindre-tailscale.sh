#!/bin/sh
# SCRUM-159 : fait rejoindre le réseau Tailscale à la VM du SIEM. Lancé UNE fois par Aya (propriétaire) avec
# « az vm run-command invoke » (voir docs/azure.md, section 1.2). La clé arrive en paramètre : elle n'est
# ni dans le dépôt, ni dans l'état Terraform, ni dans custom_data. Ce script ne l'écrit nulle part et ne l'affiche pas.
set -eu
TS_AUTHKEY="${1:?clé Tailscale attendue en premier paramètre}"

# Paquet officiel Tailscale (dépôt apt signé), pas de « curl | sh ».
install -d -m 0755 /usr/share/keyrings
curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.noarmor.gpg -o /usr/share/keyrings/tailscale-archive-keyring.gpg
curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.tailscale-keyring.list -o /etc/apt/sources.list.d/tailscale.list
apt-get update -q
apt-get install -y -q tailscale

# --ssh : connexion SSH par Tailscale (identité Tailscale + ACL), sans port SSH ouvert sur Azure.
tailscale up --auth-key="$TS_AUTHKEY" --hostname=teamslot-siem --ssh
unset TS_AUTHKEY
tailscale status --self --peers=false
