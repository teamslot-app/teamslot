#!/bin/sh
# Test E2E du parcours « groupe d'amis » en staging (SCRUM-112, ADR-017).
# Passe par la passerelle, comme le front : inscription, connexion, créneau, match, amis, places ouvertes,
# demande et acceptation d'un joueur extérieur, mes matchs, paiement, répartition, notifications dans l'application,
# annulation, espace gérant fermé aux joueurs (SCRUM-141), puis dossier de terrain (SCRUM-144).
# Tourne DANS le cluster (aucun port à ouvrir) :
#   kubectl run e2e-match --rm -i --restart=Never -n staging --image=curlimages/curl:8.10.1 \
#     --command -- sh -s < deploy/e2e/parcours-match.sh
# Crée à chaque passage trois comptes de test jetables (numéros aléatoires) et un match sur un terrain de démo.
# N'affiche ni mot de passe ni jeton.
set -u

API="${API:-http://gateway}"
STOCKAGE="${STOCKAGE:-http://garage:3900}"
TERRAIN="${TERRAIN:-a1000000-0000-4000-8000-000000000001}" # Terrain Démo Guéliz (profil demo de venue-service)
# SCRUM-144 : étape 9 (dossier de terrain). auto = ignorée si le stockage répond 503 (Garage absent, SCRUM-145) ;
# oui = 503 compte comme un échec (à mettre dans e2e-job.yaml quand Garage est dans le cluster) ; non = ignorée.
DOSSIER="${DOSSIER:-auto}"
ok=0
ko=0
REPONSE=$(mktemp)
trap 'rm -f "$REPONSE"' EXIT

reussi() { echo "OK  $1"; ok=$((ok + 1)); }
echoue() { echo "KO  $1"; ko=$((ko + 1)); }
fin() {
  echo "== RÉSULTAT : $ok OK / $ko KO =="
  [ "$ko" = 0 ]
  exit $?
}

# Valeur texte d'un champ JSON simple : champ "<json>" id
champ() { printf '%s' "$1" | sed -n "s/.*\"$2\":\"\([^\"]*\)\".*/\1/p" | head -n 1; }

# appel METHODE CHEMIN [JETON] [CORPS] -> CODE dans $code, réponse dans $corps
appel() {
  methode=$1
  chemin=$2
  jeton=${3:-}
  donnees=${4:-}
  set -- -s -o "$REPONSE" -w '%{http_code}' --max-time 30 -X "$methode" -H 'Content-Type: application/json'
  [ -n "$jeton" ] && set -- "$@" -H "Authorization: Bearer $jeton"
  [ -n "$donnees" ] && set -- "$@" -d "$donnees"
  # 000 = pas de réponse (connexion coupée, délai dépassé) : jusqu'à 3 essais, jamais sur une vraie réponse HTTP
  essai=1
  while :; do
    : > "$REPONSE"
    code=$(curl "$@" "$API$chemin")
    [ "$code" != 000 ] || [ "$essai" -ge 3 ] && break
    essai=$((essai + 1))
    sleep 3
  done
  corps=$(cat "$REPONSE" 2>/dev/null)
}

attendu() { # attendu CODE_ATTENDU LIBELLÉ
  if [ "$code" = "$1" ]; then reussi "$2 ($code)"; else echoue "$2 : $1 attendu, reçu $code $(printf '%s' "$corps" | head -c 200)"; fi
}

suffixe=$(date +%s | tail -c 9)
# SCRUM-132 : le mot de passe ne doit pas contenir les chiffres du numéro -> lettres aléatoires, jamais affichées
mdp="E2e-$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z' | head -c 12)-Staging"

echo "== 1. Comptes de test =="
appel POST /api/v1/auth/register "" "{\"phone\":\"+2126$suffixe\",\"password\":\"$mdp\",\"displayName\":\"E2E Orga $suffixe\"}"
attendu 201 "inscription de l'organisateur"
appel POST /api/v1/auth/login "" "{\"phone\":\"+2126$suffixe\",\"password\":\"$mdp\"}"
attendu 200 "connexion de l'organisateur"
orga=$(champ "$corps" accessToken)

appel POST /api/v1/auth/register "" "{\"phone\":\"+2127$suffixe\",\"password\":\"$mdp\",\"displayName\":\"E2E Ami $suffixe\"}"
attendu 201 "inscription de l'ami"
ami_id=$(champ "$corps" id)
appel POST /api/v1/auth/login "" "{\"phone\":\"+2127$suffixe\",\"password\":\"$mdp\"}"
attendu 200 "connexion de l'ami"
ami=$(champ "$corps" accessToken)
[ -n "$orga" ] && [ -n "$ami" ] && [ -n "$ami_id" ] || { echoue "jetons ou id de l'ami absents : arrêt"; fin; }

echo "== 1b. Liste des terrains (SCRUM-138) =="
appel GET "/api/v1/venues?size=50" "$orga"
attendu 200 "liste des terrains publiés"
if printf '%s' "$corps" | grep -q "\"id\":\"$TERRAIN\""; then reussi "le terrain de démo apparaît dans la liste"; else echoue "terrain de démo absent de GET /api/v1/venues"; fi

echo "== 2. Créneau libre (terrain de démo, jours J+1 à J+7) =="
creneau=""
j=1
while [ "$j" -le 7 ] && [ -z "$creneau" ]; do
  jour=$(date -u -d "@$(( $(date +%s) + 86400 * j ))" +%Y-%m-%d)
  appel GET "/api/v1/venues/$TERRAIN/slots?date=$jour" "$orga"
  if [ "$code" = 200 ]; then
    creneau=$(printf '%s' "$corps" | tr '{' '\n' | grep '"available":true' | head -n 1 | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
  fi
  j=$((j + 1))
done
if [ -n "$creneau" ]; then reussi "créneau libre trouvé le $jour"; else echoue "aucun créneau libre sur 7 jours : arrêt"; fin; fi

echo "== 3. Match (match-service sur MongoDB) =="
appel POST /api/v1/matches "$orga" "{\"slotId\":\"$creneau\"}"
attendu 201 "création du match"
match=$(champ "$corps" id)
case "$corps" in *'"status":"PENDING_PAYMENT"'*) reussi "match en attente de paiement" ;; *) echoue "statut PENDING_PAYMENT attendu" ;; esac
[ -n "$match" ] || { echoue "id du match absent : arrêt"; fin; }

echo "== 4. Participants =="
appel POST "/api/v1/matches/$match/participants" "$orga" "{\"userId\":\"$ami_id\"}"
attendu 201 "ajout de l'ami (compte)"
appel POST "/api/v1/matches/$match/participants" "$orga" '{"guestName":"Yassir"}'
attendu 201 "ajout d'un invité sans compte"
appel POST "/api/v1/matches/$match/participants" "$orga" '{"guestName":" yas sir "}'
attendu 409 "même surnom (casse et espaces ignorés) refusé"
appel POST "/api/v1/matches/$match/participants" "$ami" '{"guestName":"Karim"}'
attendu 403 "un non-organisateur ne peut pas ajouter"
appel POST "/api/v1/matches/$match/participants" "" '{"guestName":"Karim"}'
attendu 401 "sans jeton"

echo "== 4 bis. Ouvrir des places (SCRUM-78) =="
# 3 joueurs inscrits (organisateur, ami, Yassir) et 10 au plus : 7 places au maximum.
appel POST "/api/v1/matches/$match/open-spots" "$ami" '{"openSpots":2}'
attendu 403 "un non-organisateur ne peut pas ouvrir de places"
appel POST "/api/v1/matches/$match/open-spots" "$orga" '{"openSpots":0}'
attendu 400 "zéro place refusé"
appel POST "/api/v1/matches/$match/open-spots" "$orga" '{"openSpots":8}'
attendu 400 "plus de places que la capacité refusé"
appel POST "/api/v1/matches/$match/open-spots" "$orga" '{"openSpots":2}'
attendu 200 "l'organisateur ouvre 2 places"
case "$corps" in *'"openSpots":2'*) reussi "2 places ouvertes" ;; *) echoue "openSpots 2 attendu" ;; esac
appel POST "/api/v1/matches/$match/open-spots" "" '{"openSpots":2}'
attendu 401 "ouvrir des places sans jeton"

echo "== 4 ter. Matchs ouverts (SCRUM-118) =="
# Le jour du créneau ($jour, UTC) est aussi le jour à Marrakech : UTC+0 depuis le 20/09/2026 (tzdata 2026c).
appel GET "/api/v1/matches/open?date=$jour" "$ami"
attendu 200 "l'ami voit les matchs ouverts du $jour"
case "$corps" in *"\"id\":\"$match\""*) reussi "le match aux places ouvertes est listé" ;; *) echoue "match $match absent de la liste" ;; esac
case "$corps" in *Yassir*|*guestName*|*ownerId*) echoue "la liste contient des données de participants" ;; *) reussi "aucune donnée de participant dans la liste" ;; esac
appel GET "/api/v1/matches/open?date=$jour" ""
attendu 401 "matchs ouverts sans jeton"

echo "== 4 quater. Rejoindre un match (SCRUM-79) =="
# Un troisième compte, qui n'est pas encore dans le match, demande une des 2 places ouvertes.
appel POST /api/v1/auth/register "" "{\"phone\":\"+2125$suffixe\",\"password\":\"$mdp\",\"displayName\":\"E2E Joueur $suffixe\"}"
attendu 201 "inscription du joueur extérieur"
joueur_id=$(champ "$corps" id)
appel POST /api/v1/auth/login "" "{\"phone\":\"+2125$suffixe\",\"password\":\"$mdp\"}"
attendu 200 "connexion du joueur extérieur"
joueur=$(champ "$corps" accessToken)
[ -n "$joueur" ] && [ -n "$joueur_id" ] || { echoue "jeton ou id du joueur extérieur absent : arrêt"; fin; }
appel POST "/api/v1/matches/$match/join" "$joueur"
attendu 202 "le joueur demande à rejoindre"
appel POST "/api/v1/matches/$match/join" "$joueur"
attendu 409 "deuxième demande du même joueur refusée"
appel POST "/api/v1/matches/$match/join" "$ami"
attendu 409 "un participant ne peut pas demander"
appel GET "/api/v1/matches/$match/join-requests" "$ami"
attendu 403 "un non-organisateur ne voit pas les demandes"
appel GET "/api/v1/matches/$match/join-requests" "$orga"
attendu 200 "l'organisateur voit les demandes"
case "$corps" in *"$joueur_id"*) reussi "la demande du joueur est listée" ;; *) echoue "demande du joueur absente" ;; esac
appel POST "/api/v1/matches/$match/join-requests/$joueur_id/accept" "$ami"
attendu 403 "un non-organisateur ne peut pas accepter"
appel POST "/api/v1/matches/$match/join-requests/$joueur_id/accept" "$orga"
attendu 200 "l'organisateur accepte le joueur"
case "$corps" in *'"status":"CONFIRMED"'*) reussi "joueur CONFIRMED" ;; *) echoue "statut CONFIRMED attendu" ;; esac
appel POST "/api/v1/matches/$match/join-requests/$joueur_id/accept" "$orga"
attendu 404 "accepter deux fois : plus de demande"
appel POST "/api/v1/matches/$match/join" ""
attendu 401 "demander sans jeton"

echo "== 4 quinquies. Mes matchs à venir (SCRUM-77) =="
appel GET /api/v1/matches "$orga"
attendu 200 "l'organisateur lit ses matchs à venir"
case "$corps" in *"\"id\":\"$match\""*) reussi "le match est dans les matchs de l'organisateur" ;; *) echoue "match $match absent des matchs de l'organisateur" ;; esac
case "$corps" in *Yassir*|*guestName*|*participants*|*joinRequests*) echoue "mes matchs contient des données d'autres joueurs" ;; *) reussi "aucune donnée d'autres joueurs dans mes matchs" ;; esac
appel GET /api/v1/matches "$joueur"
attendu 200 "le joueur accepté lit ses matchs à venir"
case "$corps" in *"\"id\":\"$match\""*) reussi "le joueur accepté voit le match" ;; *) echoue "match $match absent des matchs du joueur accepté" ;; esac
appel GET "/api/v1/matches/$match" "$ami"
attendu 200 "l'ami ouvre le détail du match"
appel GET /api/v1/matches ""
attendu 401 "mes matchs sans jeton"
appel GET "/api/v1/matches/$match" ""
attendu 401 "détail d'un match sans jeton"

# SCRUM-167 : avec une clé Stripe, le paiement simulé est refusé (409 checkout-required) et la carte se saisit sur la
# page de Stripe : le test choisit alors le paiement sur place, qui confirme aussi le match. STRIPE=oui le retient.
STRIPE=non
payer() {
  appel POST "/api/v1/payments/$1/online" "$orga"
  case "$code$corps" in
    409*checkout-required*)
      STRIPE=oui
      echo "    Stripe actif : paiement simulé refusé (409), paiement sur place à la place"
      appel POST "/api/v1/payments/$1/on-site" "$orga"
      ;;
  esac
}
echo "== 5. Paiement en ligne (payment-service, puis événement Kafka vers match-service) =="
i=0
code=000
while [ "$i" -lt 30 ] && [ "$code" != 200 ]; do
  appel GET "/api/v1/payments/$match" "$orga"
  [ "$code" = 200 ] || sleep 2
  i=$((i + 1))
done
attendu 200 "paiement créé par match.created (Kafka)"
payer "$match"
attendu 200 "paiement du match"
if [ "$STRIPE" = oui ]; then statut=ON_SITE_ACCEPTED; else statut=COMPLETED; fi
case "$corps" in *"\"status\":\"$statut\""*) reussi "paiement $statut" ;; *) echoue "statut $statut attendu" ;; esac

echo "== 6. Répartition (match CONFIRMED par payment.completed) =="
i=0
code=000
while [ "$i" -lt 30 ] && [ "$code" != 200 ]; do
  appel POST "/api/v1/matches/$match/split?strategy=random" "$orga"
  [ "$code" = 200 ] || sleep 2
  i=$((i + 1))
done
attendu 200 "répartition après confirmation du match"
appel POST "/api/v1/matches/$match/split?strategy=random" "$ami"
attendu 403 "un non-organisateur ne peut pas répartir"

echo "== 7. Liste des participants vue par l'ami =="
appel GET "/api/v1/matches/$match/participants" "$ami"
attendu 200 "l'ami voit la liste"
cotes=$(printf '%s' "$corps" | grep -o '"side":"[AB]"' | wc -l | tr -d ' ')
if [ "$cotes" = 4 ]; then reussi "4 joueurs répartis (organisateur, ami, Yassir, joueur accepté)"; else echoue "4 côtés attendus, $cotes trouvés"; fi

echo "== 7 bis. Notifications dans l'application (SCRUM-81) =="
# notification-service consomme les événements Kafka : on attend jusqu'à 60 s que les notifications arrivent.
# L'ami a été ajouté (participant_added) puis le match est confirmé (confirmed) ; le joueur extérieur a été accepté.
i=0
vu=non
while [ "$i" -lt 30 ] && [ "$vu" = non ]; do
  appel GET /api/v1/notifications "$ami"
  case "$corps" in *MATCH_PARTICIPANT_ADDED*MATCH_CONFIRMED*|*MATCH_CONFIRMED*MATCH_PARTICIPANT_ADDED*) vu=oui ;; *) sleep 2 ;; esac
  i=$((i + 1))
done
attendu 200 "l'ami lit ses notifications"
if [ "$vu" = oui ]; then reussi "l'ami est prévenu : ajouté au match, puis match confirmé"; else echoue "notifications de l'ami absentes après 60 s"; fi
case "$corps" in *"\"matchId\":\"$match\""*) reussi "les notifications portent le bon match" ;; *) echoue "match $match absent des notifications" ;; esac
case "$corps" in *Yassir*|*phone*|*displayName*) echoue "une notification contient une donnée personnelle" ;; *) reussi "aucune donnée personnelle dans les notifications" ;; esac
notif=$(champ "$corps" id)
[ -n "$notif" ] || { echoue "id de notification absent : arrêt"; fin; }
appel POST "/api/v1/notifications/$notif/read" "$orga"
attendu 404 "l'organisateur ne peut pas marquer la notification de l'ami"
appel POST "/api/v1/notifications/$notif/read" "$ami"
attendu 204 "l'ami marque sa notification comme lue"
appel POST "/api/v1/notifications/$notif/read" "$ami"
attendu 204 "marquer deux fois : même résultat"
appel GET /api/v1/notifications "$ami"
case "$corps" in *'"readAt":"'*) reussi "la notification est lue" ;; *) echoue "readAt attendu après lecture" ;; esac
i=0
vu=non
while [ "$i" -lt 30 ] && [ "$vu" = non ]; do
  appel GET /api/v1/notifications "$joueur"
  case "$corps" in *MATCH_JOIN_ACCEPTED*) vu=oui ;; *) sleep 2 ;; esac
  i=$((i + 1))
done
if [ "$vu" = oui ]; then reussi "le joueur accepté est prévenu"; else echoue "notification d'acceptation absente après 60 s"; fi
appel GET "/api/v1/notifications?limit=0" "$ami"
attendu 400 "limit hors bornes refusé"
appel GET /api/v1/notifications ""
attendu 401 "mes notifications sans jeton"

echo "== 8. Annulation d'un match payé (SCRUM-76) =="
# Les passages précédents occupent des créneaux : on cherche à nouveau sur J+1 à J+7.
creneau2=""
j=1
while [ "$j" -le 7 ] && [ -z "$creneau2" ]; do
  jour2=$(date -u -d "@$(( $(date +%s) + 86400 * j ))" +%Y-%m-%d)
  appel GET "/api/v1/venues/$TERRAIN/slots?date=$jour2" "$orga"
  if [ "$code" = 200 ]; then
    creneau2=$(printf '%s' "$corps" | tr '{' '\n' | grep '"available":true' | head -n 1 | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
  fi
  j=$((j + 1))
done
if [ -n "$creneau2" ]; then reussi "second créneau libre trouvé le $jour2"; else echoue "aucun second créneau libre sur 7 jours : arrêt"; fin; fi
appel POST /api/v1/matches "$orga" "{\"slotId\":\"$creneau2\"}"
attendu 201 "second match"
match2=$(champ "$corps" id)
i=0
code=000
while [ "$i" -lt 30 ] && [ "$code" != 200 ]; do
  appel GET "/api/v1/payments/$match2" "$orga"
  [ "$code" = 200 ] || sleep 2
  i=$((i + 1))
done
payer "$match2"
attendu 200 "paiement du second match"
appel POST "/api/v1/matches/$match2/cancel" "$ami"
attendu 403 "un non-organisateur ne peut pas annuler"
appel POST "/api/v1/matches/$match2/cancel" "$orga"
attendu 204 "annulation par l'organisateur"
appel POST "/api/v1/matches/$match2/cancel" "$orga"
attendu 409 "un match déjà annulé ne peut pas l'être deux fois"
# SCRUM-77 : le match annulé reste dans les matchs de l'organisateur ; l'ami n'en fait pas partie
appel GET /api/v1/matches "$orga"
if printf '%s' "$corps" | tr '{' '\n' | grep "\"id\":\"$match2\"" | grep -q '"status":"CANCELLED"'; then
  reussi "le match annulé reste affiché dans mes matchs"
else
  echoue "match annulé $match2 absent ou pas CANCELLED dans mes matchs"
fi
appel GET "/api/v1/matches/$match2" "$ami"
attendu 404 "l'ami n'a pas accès au détail d'un match dont il ne fait pas partie"
appel GET /api/v1/matches "$ami"
case "$corps" in *"$match2"*) echoue "l'ami voit un match dont il ne fait pas partie" ;; *) reussi "jamais les matchs des autres" ;; esac
if [ "$STRIPE" = oui ]; then
  echo "    remboursement ignoré : paiement sur place, rien n'a été débité"
else
  i=0
  rembourse=non
  while [ "$i" -lt 30 ] && [ "$rembourse" = non ]; do
    appel GET "/api/v1/payments/$match2" "$orga"
    case "$corps" in *'"status":"REFUNDED"'*) rembourse=oui ;; *) sleep 2 ;; esac
    i=$((i + 1))
  done
  if [ "$rembourse" = oui ]; then reussi "paiement remboursé (match.cancelled -> payment-service)"; else echoue "paiement pas REFUNDED après 60 s"; fi
fi
i=0
libre=non
while [ "$i" -lt 30 ] && [ "$libre" = non ]; do
  appel GET "/api/v1/venues/$TERRAIN/slots?date=$jour2" "$orga"
  if printf '%s' "$corps" | tr '{' '\n' | grep "\"id\":\"$creneau2\"" | grep -q '"available":true'; then
    libre=oui
  else
    sleep 2
  fi
  i=$((i + 1))
done
if [ "$libre" = oui ]; then reussi "créneau de nouveau libre (match.cancelled -> venue-service)"; else echoue "créneau toujours réservé après 60 s"; fi

echo "== 8 bis. Espace gérant fermé aux joueurs (SCRUM-141) =="
# Le terrain de démo appartient à un autre compte : un joueur ne publie pas de créneau, ne lit pas les réservations
# et n'encaisse pas un match (403, droit vérifié avant l'état). Aucune donnée n'est créée ni modifiée.
appel POST "/api/v1/venues/$TERRAIN/slots" "$orga" "{\"starts\":[\"${jour}T09:00:00Z\"]}"
attendu 403 "un joueur ne publie pas de créneau"
appel POST "/api/v1/venues/$TERRAIN/slots" "" "{\"starts\":[\"${jour}T09:00:00Z\"]}"
attendu 401 "publier un créneau sans jeton"
appel GET "/api/v1/venues/$TERRAIN/reservations?date=$jour" "$orga"
attendu 403 "un joueur ne lit pas les réservations du terrain"
appel GET "/api/v1/venues/$TERRAIN/reservations?date=$jour" ""
attendu 401 "réservations sans jeton"
appel POST "/api/v1/payments/$match/collected" "$orga"
attendu 403 "un joueur n'encaisse pas (même son propre match)"
appel POST "/api/v1/payments/$match/collected" ""
attendu 401 "encaissement sans jeton"

echo "== 9. Dossier de terrain (SCRUM-144) =="
# Compte jetable dédié : le compte passe en managerStatus PENDING, les autres comptes du test n'en sont pas affectés.
# Fichiers de test minimaux, écrits dans /tmp : une image PNG de 1 x 1 pixel et un PDF d'une ligne.
# Le Job n'a aucune clé S3 : il ne lit les fichiers qu'avec le lien signé que renvoie l'API.
# fichier METHODE CHEMIN JETON FICHIER -> envoi multipart (champ « file »), code et réponse comme appel()
fichier() {
  : > "$REPONSE"
  code=$(curl -s -o "$REPONSE" -w '%{http_code}' --max-time 30 -X "$1" -H "Authorization: Bearer $3" \
    -F "file=@$4" "$API$2")
  corps=$(cat "$REPONSE" 2>/dev/null)
}
# lien URL -> GET direct (sans passerelle) du lien de stockage, code dans $code, début du contenu dans $corps
# Le lien est signé pour l'adresse publique, que le Job ne joint pas : on appelle Garage en gardant le Host signé.
lien() {
  : > "$REPONSE"
  reste=${1#*://}
  code=$(curl -s -o "$REPONSE" -w '%{http_code}' --max-time 30 -H "Host: ${reste%%/*}" "$STOCKAGE/${reste#*/}")
  corps=$(head -c 5 "$REPONSE" 2>/dev/null)
}
if [ "$DOSSIER" = non ]; then
  echo "    ignorée (DOSSIER=non)"
else
  PHOTO=$(mktemp)
  PATENTE=$(mktemp)
  trap 'rm -f "$REPONSE" "$PHOTO" "$PATENTE"' EXIT
  echo 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' \
    | base64 -d > "$PHOTO"
  printf '%%PDF-1.4\n%% Patente de test E2E (aucune donnee reelle)\n%%%%EOF\n' > "$PATENTE"

  appel POST /api/v1/auth/register "" "{\"phone\":\"+2128$suffixe\",\"password\":\"$mdp\",\"displayName\":\"E2E Gerant $suffixe\"}"
  attendu 201 "inscription du futur gérant"
  appel POST /api/v1/auth/login "" "{\"phone\":\"+2128$suffixe\",\"password\":\"$mdp\"}"
  attendu 200 "connexion du futur gérant"
  gerant=$(champ "$corps" accessToken)
  [ -n "$gerant" ] || { echoue "jeton du futur gérant absent : arrêt"; fin; }

  appel GET /api/v1/venue-applications/me ""
  attendu 401 "dossier sans jeton"
  appel PUT /api/v1/venue-applications/me "$gerant" "{\"name\":\"Terrain E2E $suffixe\",\"description\":\"Dossier de test E2E\",\"address\":\"Gueliz, Marrakech\",\"latitude\":31.6340,\"longitude\":-8.0083,\"pricePerHour\":{\"amount\":30000,\"currency\":\"MAD\"},\"acceptsOnSitePayment\":true}"
  attendu 200 "brouillon du dossier enregistré par la passerelle"
  case "$corps" in *'"status":"BROUILLON"'*) reussi "dossier en BROUILLON" ;; *) echoue "statut BROUILLON attendu" ;; esac

  fichier POST /api/v1/venue-applications/me/photos "$gerant" "$PHOTO"
  if [ "$code" = 503 ] && [ "$DOSSIER" = auto ]; then
    echo "    IGNORÉ : stockage indisponible (503), Garage pas encore dans le cluster (SCRUM-145)"
  else
    attendu 201 "photo envoyée (type vérifié, EXIF retiré)"
    appel POST /api/v1/venue-applications/me/submit "$gerant"
    attendu 409 "envoi refusé sans patente"
    fichier PUT /api/v1/venue-applications/me/patente "$gerant" "$PATENTE"
    attendu 200 "patente déposée"

    appel GET /api/v1/venue-applications/me/patente "$gerant"
    attendu 200 "lien temporaire de la patente"
    url=$(champ "$corps" url)
    if [ -z "$url" ]; then
      echoue "lien de la patente absent"
    else
      lien "${url%%\?*}"
      if [ "$code" = 403 ]; then reussi "patente refusée sans signature (403)"; else echoue "patente sans signature : 403 attendu, reçu $code"; fi
      lien "$url"
      if [ "$code" = 200 ] && [ "$corps" = "%PDF-" ]; then
        reussi "patente lue avec le lien signé"
      else
        echoue "patente avec le lien signé : 200 et un PDF attendus, reçu $code"
      fi
    fi

    appel POST /api/v1/venue-applications/me/submit "$gerant"
    attendu 200 "dossier envoyé"
    case "$corps" in *'"status":"EN_ATTENTE"'*) reussi "dossier EN_ATTENTE" ;; *) echoue "statut EN_ATTENTE attendu" ;; esac
    appel PUT /api/v1/venue-applications/me "$gerant" '{"name":"Autre nom"}'
    attendu 409 "dossier envoyé plus modifiable"

    # venue.application_submitted (outbox, Kafka) -> identity-service : managerStatus PENDING, rôle toujours PLAYER
    i=0
    attente=non
    while [ "$i" -lt 30 ] && [ "$attente" = non ]; do
      appel GET /api/v1/users/me "$gerant"
      case "$corps" in *'"managerStatus":"PENDING"'*) attente=oui ;; *) sleep 2 ;; esac
      i=$((i + 1))
    done
    if [ "$attente" = oui ]; then reussi "compte en managerStatus PENDING"; else echoue "managerStatus pas PENDING après 60 s"; fi
    case "$corps" in *'"platformRole":"PLAYER"'*) reussi "rôle toujours PLAYER (pas de gérant sans validation)" ;; *) echoue "platformRole PLAYER attendu" ;; esac
  fi
fi

echo "    matchs testés : $match (joué), $match2 (annulé)"
fin
