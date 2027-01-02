#!/usr/bin/env bash
# Crée les SealedSecrets des quatre bases (team, messaging, search, review) pour le staging.
# Lancé une fois, depuis la racine du dépôt, par une personne qui a le certificat PUBLIC du cluster :
#   bash deploy/k8s/components/services-facultatifs/sceller-secrets.sh ~/pub-cert.pem
# Pour une partie seulement, nommer les bases : … sceller-secrets.sh ~/pub-cert.pem search
# Le mot de passe est tiré au sort, jamais affiché ni écrit en clair : il n'existe que dans le tuyau vers kubeseal.
# Un fichier déjà présent n'est pas remplacé (le mot de passe de la base ne correspondrait plus).
set -euo pipefail
CERT="${1:?Donne le chemin du certificat public, par exemple ~/pub-cert.pem}"
SORTIE="deploy/k8s/overlays/staging/sealed-secrets"
[ -f "$CERT" ] || { echo "Certificat introuvable : $CERT" >&2; exit 1; }
[ -d "$SORTIE" ] || { echo "À lancer depuis la racine du dépôt." >&2; exit 1; }

shift
[ "$#" -gt 0 ] || set -- team messaging search review
for base in "$@"; do
  case "$base" in
    team | messaging | search | review) ;;
    *) echo "Base inconnue : $base (team, messaging, search ou review)." >&2; exit 1 ;;
  esac
done

for base in "$@"; do
  fichier="$SORTIE/$base-db.yaml"
  if [ -e "$fichier" ]; then
    echo "$fichier existe déjà : gardé."
    continue
  fi
  provisoire="$(mktemp)"
  # printf est une commande interne de bash : le mot de passe n'apparaît pas dans la liste des processus.
  mdp="$(openssl rand -hex 24)"
  printf 'apiVersion: v1\nkind: Secret\nmetadata:\n  name: %s-db\n  namespace: staging\nstringData:\n  DB_USER: %s_user\n  DB_PASSWORD: "%s"\n' \
    "$base" "$base" "$mdp" | kubeseal --cert "$CERT" --format yaml > "$provisoire"
  unset mdp
  mv "$provisoire" "$fichier"
  chmod 644 "$fichier"
  echo "$fichier créé."
done
