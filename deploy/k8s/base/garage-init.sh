#!/bin/sh
# SCRUM-145 : API d'administration de Garage v2 (port 3903). N'affiche aucun secret.
set -eu
umask 077
API=http://garage:3903/v2
printf 'header = "Authorization: Bearer %s"\n' "$GARAGE_ADMIN_TOKEN" > /tmp/auth

# appel CHEMIN [CORPS] -> code HTTP dans $code, réponse dans /tmp/rep (GET sans corps, POST avec)
appel() {
  if [ -n "${2:-}" ]; then
    printf '%s' "$2" > /tmp/corps
    code=$(curl -s -K /tmp/auth -o /tmp/rep -w '%{http_code}' --max-time 20 -H 'Content-Type: application/json' --data @/tmp/corps "$API/$1") || code=000
  else
    code=$(curl -s -K /tmp/auth -o /tmp/rep -w '%{http_code}' --max-time 20 "$API/$1") || code=000
  fi
}
exiger() { [ "$code" = 200 ] || { echo "Échec : $1 (HTTP $code)"; exit 1; }; }
champ() { tr -d ' \n' < /tmp/rep | grep -o "\"$1\":\"\{0,1\}[^\",}]*" | head -n 1 | sed 's/^[^:]*://; s/^"//'; }

i=0
appel GetClusterStatus
while [ "$code" != 200 ] && [ "$i" -lt 30 ]; do sleep 2; i=$((i + 1)); appel GetClusterStatus; done
exiger "Garage injoignable"
noeud=$(champ id)

appel GetClusterLayout
exiger "lecture de la disposition"
if [ "$(champ version)" = 0 ]; then
  appel UpdateClusterLayout "{\"roles\":[{\"id\":\"$noeud\",\"zone\":\"dc1\",\"capacity\":1000000000,\"tags\":[]}]}"
  exiger "attribution du nœud"
  appel ApplyClusterLayout '{"version":1}'
  exiger "application de la disposition"
  echo "Disposition appliquée"
fi

appel "GetKeyInfo?id=$S3_ACCESS_KEY"
if [ "$code" != 200 ]; then
  appel ImportKey "{\"accessKeyId\":\"$S3_ACCESS_KEY\",\"secretAccessKey\":\"$S3_SECRET_KEY\",\"name\":\"venue-service\"}"
  exiger "import de la clé de venue-service"
  echo "Clé importée"
fi

for espace in terrains-photos terrains-patentes; do
  appel "GetBucketInfo?globalAlias=$espace"
  if [ "$code" != 200 ]; then
    appel CreateBucket "{\"globalAlias\":\"$espace\"}"
    exiger "création de $espace"
  fi
  id=$(champ id)
  # Lecture et écriture seulement (pas propriétaire)
  appel AllowBucketKey "{\"bucketId\":\"$id\",\"accessKeyId\":\"$S3_ACCESS_KEY\",\"permissions\":{\"read\":true,\"write\":true,\"owner\":false}}"
  exiger "droits sur $espace"
  echo "$espace prêt"
done
echo "Garage initialisé"
