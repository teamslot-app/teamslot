#!/usr/bin/env bash
# SCRUM-167 : scelle la clé Stripe de TEST pour le staging et la branche dans l'overlay (docs/paiement-stripe.md).
#   bash deploy/k8s/overlays/staging/sceller-stripe.sh ~/pub-cert.pem
# La clé est demandée au clavier sans s'afficher : ni à l'écran, ni dans l'historique, ni dans un fichier en clair.
# À relancer pour changer la clé.
set -euo pipefail
CERT="${1:?Donne le chemin du certificat public du cluster, par exemple ~/pub-cert.pem}"
DOSSIER="deploy/k8s/overlays/staging"
SORTIE="$DOSSIER/sealed-secrets/stripe.yaml"
KUSTOMIZATION="$DOSSIER/kustomization.yaml"
[ -f "$CERT" ] || { echo "Certificat introuvable : $CERT" >&2; exit 1; }
[ -f "$KUSTOMIZATION" ] || { echo "À lancer depuis la racine du dépôt." >&2; exit 1; }
command -v kubeseal > /dev/null || { echo "kubeseal n'est pas installé." >&2; exit 1; }

read -rsp "Colle la clé secrète de TEST (sk_test_…), puis Entrée. Rien ne s'affiche : " CLE
echo
CLE="${CLE//[[:space:]]/}"
if [[ ! "$CLE" =~ ^(sk|rk)_test_[A-Za-z0-9]+$ ]]; then
  unset CLE
  echo "Clé refusée : elle doit commencer par sk_test_ ou rk_test_ (jamais une clé live)." >&2
  exit 1
fi
provisoire="$(mktemp)"
trap 'rm -f "$provisoire"' EXIT
# printf est une commande interne de bash : la clé n'apparaît pas dans la liste des processus.
printf 'apiVersion: v1\nkind: Secret\nmetadata:\n  name: stripe\n  namespace: staging\nstringData:\n  STRIPE_SECRET_KEY: "%s"\n' "$CLE" \
  | kubeseal --cert "$CERT" --format yaml > "$provisoire"
unset CLE
grep -q '^kind: SealedSecret' "$provisoire" || { echo "kubeseal n'a rien scellé." >&2; exit 1; }
cp "$provisoire" "$SORTIE"
chmod 644 "$SORTIE"

grep -q '^- sealed-secrets/stripe.yaml$' "$KUSTOMIZATION" \
  || sed -i 's|^- sealed-secrets/payment-db.yaml$|&\n- sealed-secrets/stripe.yaml|' "$KUSTOMIZATION"
sed -i "s|teamslot.ma/stripe: \".*\"|teamslot.ma/stripe: \"$(date -u +%Y-%m-%dT%H:%M)\"|" "$KUSTOMIZATION"
echo "Clé scellée. Deux fichiers à commiter :"
echo "  $SORTIE"
echo "  $KUSTOMIZATION"
