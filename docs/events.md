# Catalogue des événements Kafka — TeamSlot

| | |
|---|---|
| **Ticket** | SCRUM-24 |
| **Version** | 1.8 — Sprint 4 (`identity.password_reset_requested`, mot de passe oublié) |
| **Source** | Conception TeamSlot, section 7.3 ; contrats `docs/api/*.yaml` |

Les services communiquent par événements (ADR-002). Ce catalogue est **la référence** : un producteur n'émet que des événements listés ici, avec ces noms et ces champs, et tout nouvel événement est ajouté dans ce fichier **dans la même pull request** que le code qui le produit.

---

## 1. Conventions

| Règle | Détail |
|---|---|
| **Nom du topic** | `domaine.événement`, en minuscules, au passé : `slot.reserved`, `match.created`. Un topic par type d'événement. |
| **Clé du message** | L'identifiant de l'agrégat concerné (voir la colonne « Clé »). Tous les événements d'un même match arrivent ainsi dans l'ordre. |
| **Format** | JSON, enveloppe commune ci-dessous. Dates en ISO 8601 UTC, identifiants en UUID. |
| **Montants** | En centimes, avec la devise à côté : `"totalAmount": 30000, "currency": "MAD"` pour 300 MAD. |
| **Publication fiable** | Le producteur écrit l'événement dans une table *outbox* dans la même transaction que son changement d'état ; un relais le publie ensuite. Aucun événement n'est perdu si le service s'arrête entre les deux. |
| **Idempotence** | Chaque consommateur enregistre les `eventId` déjà traités : un événement reçu deux fois n'a qu'un seul effet. |
| **Message invalide** | Mis de côté dans un topic `*.dlt` (*dead-letter topic*) sans bloquer les suivants. |
| **Données personnelles** | Le strict nécessaire : un invité sans compte n'apparaît que par son surnom ; aucun mot de passe ni jeton dans un événement. |

### Règle d'évolution

> **On ajoute des champs, on n'en supprime jamais.**
> Un consommateur ignore les champs qu'il ne connaît pas. Si un changement casse la compatibilité (renommer, supprimer, changer un type), on incrémente `version` et le producteur publie les deux versions le temps que tous les consommateurs migrent.

## 2. Enveloppe commune

Tous les événements ont la même enveloppe ; seul `data` change.

```json
{
  "eventId": "8c1f2a4e-6b1d-4f3a-9e2c-1d5b7a9c0e11",
  "type": "match.teams_split",
  "version": 1,
  "occurredAt": "2026-10-12T20:02:00Z",
  "producer": "match-service",
  "correlationId": "7d9f3a2e-1b4c-4e8f-9a6d-2c5b8e1f0a37",
  "data": {
    "matchId": "3f0c9b2a-7e41-4d8a-b1c6-2a9e5f7d4c10",
    "strategy": "random",
    "sideA": ["user:12", "guest:Yassir"],
    "sideB": ["user:7", "user:31"]
  }
}
```

| Champ | Type | Rôle |
|---|---|---|
| `eventId` | UUID | Identifiant unique de l'événement, utilisé pour l'idempotence |
| `type` | texte | Nom du topic (`match.teams_split`) |
| `version` | entier | Version du schéma de `data` ; commence à 1 |
| `occurredAt` | date-heure UTC | Moment où le fait s'est produit |
| `producer` | texte | Service émetteur (`match-service`) |
| `correlationId` | UUID, **facultatif** | Identifiant de la requête HTTP d'origine (`X-Correlation-Id`, SCRUM-89). Absent si l'événement n'a pas été produit pendant une requête, et dans les événements écrits avant. Un consommateur ignore une valeur qui n'est pas un UUID, sans rejeter l'événement |
| `data` | objet | Contenu propre à l'événement (tableaux ci-dessous) |

## 3. Événements par service

La colonne **S1** marque les événements nécessaires aux stories du Sprint 1 (SCRUM-57 à 62).

### identity-service

| Topic | Clé | Consommateurs | Champs de `data` | S1 |
|---|---|---|---|---|
| `user.registered` | userId | notification | userId, displayName, phone, email | ✓ |
| `identity.email_verification_requested` | userId | notification | userId, email, displayName, code, expiresAt | |
| `identity.password_reset_requested` | userId | notification | userId, email, displayName, code, expiresAt | |

`identity.email_verification_requested` transporte le code à 6 chiffres en clair : c'est le **seul** endroit où il
circule (en base, identity-service ne garde que son empreinte). Aucun producteur ni consommateur ne doit l'écrire
dans un log, une trace ou un message d'erreur ; le topic `.dlt` le contient aussi, il est soumis aux mêmes règles.
Publié via l'outbox, dans la même transaction que la création du compte ou le renvoi du code.
`identity.password_reset_requested` (mot de passe oublié) a les mêmes champs et suit les mêmes règles.

```json
{
  "eventId": "6c0f6b0e-3a52-4bc4-9f5e-2f0b1d9c7a10",
  "type": "identity.email_verification_requested",
  "version": 1,
  "occurredAt": "2026-11-12T14:05:00Z",
  "producer": "identity-service",
  "correlationId": "0d6b2f9e-41a7-4c3e-9d4a-6b8a2e1f5c33",
  "data": {
    "userId": "5f1d7c2a-8b3e-4a90-b6f1-2c7d9e0a4b18",
    "email": "yassir@example.com",
    "displayName": "Yassir",
    "code": "482913",
    "expiresAt": "2026-11-12T14:20:00Z"
  }
}
```

### venue-service

| Topic | Clé | Consommateurs | Champs de `data` | S1 |
|---|---|---|---|---|
| `venue.created` | venueId | search, match, payment | venueId, ownerId, name, latitude, longitude, pricePerHour, acceptsOnSitePayment | |
| `venue.application_submitted` | applicationId | identity | applicationId, ownerId, submittedAt (aucun contenu du dossier, aucun fichier) — produit depuis SCRUM-144 | |
| `venue.application_approved` | applicationId | identity | applicationId, ownerId, venueId, decidedAt (ni l'administrateur, ni le contenu du dossier) — produit depuis SCRUM-137, avec `venue.created` dans la même transaction | |
| `venue.application_rejected` | applicationId | identity | applicationId, ownerId, decidedAt (**sans le motif** : le propriétaire le lit dans son dossier) — produit depuis SCRUM-137 | |
| `venue.updated` | venueId | search, match | venueId, champs modifiés | |
| `slot.reserved` | venueId | search, match | venueId, slotId, matchId, start, end, totalAmount, currency | ✓ |
| `slot.released` | venueId | search, match | venueId, slotId, matchId, reason | ✓ |

### team-service

| Topic | Clé | Consommateurs | Champs de `data` | S1 |
|---|---|---|---|---|
| `team.created` | teamId | search, match | teamId, name, city, captainId | |
| `team.invitation_sent` | teamId | notification | teamId, invitationId, userId, type (INVITATION / JOIN_REQUEST) | |
| `team.member_joined` | teamId | match, notification, search | teamId, userId, role | |
| `team.member_left` | teamId | match, notification, search | teamId, userId | |
| `team.captain_changed` | teamId | match, notification | teamId, previousCaptainId, newCaptainId | |

### match-service

| Topic | Clé | Consommateurs | Champs de `data` | S1 |
|---|---|---|---|---|
| `match.created` | matchId | payment, notification, search | matchId, kind, visibility, ownerId, payerId, venueId, slotId, startsAt, totalAmount, currency, acceptsOnSitePayment | ✓ |
| `match.participant_added` | matchId | notification, messaging | matchId, participantId, userId ou guestName | ✓ |
| `match.co_organizer_added` | matchId | notification | matchId, userId | |
| `match.spots_opened` | matchId | search, notification | matchId, venueId, startsAt, openSpots (nombre de places ouvertes après l'appel ; aucun participant) — produit depuis SCRUM-78 | |
| `match.join_requested` | matchId | notification | matchId, userId (le joueur qui demande) — produit depuis SCRUM-79 | |
| `match.join_accepted` | matchId | notification, messaging, search | matchId, userId (le joueur accepté, devenu participant CONFIRMED) — produit depuis SCRUM-79 | |
| `match.challenge_posted` | matchId | search, notification | matchId, teamId, opponentTeamId (défi direct), visibility, startsAt — produit depuis SCRUM-164 | |
| `match.challenge_accepted` | matchId | notification, messaging | matchId, teamId, opponentTeamId — produit depuis SCRUM-164 | |
| `match.confirmed` | matchId | notification, search | matchId | ✓ |
| `match.teams_split` | matchId | notification | matchId, strategy, sideA, sideB (`user:<id>` ou `guest:<surnom>`) | ✓ |
| `match.cancelled` | matchId | venue, payment, notification, search | matchId, reason, cancelledBy | |
| `match.no_show` | matchId | review, notification | matchId, absentUserIds | Produit depuis SCRUM-166 : l'organisateur signale les absents (POST /matches/{id}/no-shows) |
| `match.result_submitted` | matchId | notification | matchId, scoreA, scoreB, submittedBy — produit depuis SCRUM-165 | |
| `match.result_confirmed` | matchId | team, review, notification | matchId, scoreA, scoreB ; ajoutés par SCRUM-165 : kind, userIds (comptes qui ont joué : organisateur et participants INVITED/CONFIRMED), sideA et sideB (comptes de chaque côté d’après le tirage ; pour un défi, d’après l’équipe dont chacun est membre, projetée par match depuis team.member_joined et team.member_left), jamais de surnom ; ajoutés par SCRUM-169 : teamA et teamB (équipe qui défie, équipe qui a accepté) pour un match TEAM_VS_TEAM, null sinon | |
| `match.result_disputed` | matchId | notification | matchId — produit depuis SCRUM-165 | |
| `match.mvp_elected` | matchId | team, review, notification | matchId, participantIds (ex æquo possibles) ; ajouté par SCRUM-165 : userIds (comptes des élus, sans les invités) | |

### payment-service

| Topic | Clé | Consommateurs | Champs de `data` | S1 |
|---|---|---|---|---|
| `payment.completed` | matchId | match, notification | matchId, paymentId, payerId, mode (ONLINE), totalAmount, currency | ✓ |
| `payment.on_site_accepted` | matchId | match, notification | matchId, paymentId, payerId, totalAmount, currency | ✓ |
| `payment.collected_on_site` | matchId | match, review | matchId, paymentId, collectedBy, collectedAt | |
| `payment.failed` | matchId | match, notification | matchId, paymentId, reason | |
| `payment.refunded` | matchId | notification | matchId, paymentId, amount, currency | |

### review-service

| Topic | Clé | Consommateurs | Champs de `data` | S1 |
|---|---|---|---|---|
| `player.stats_updated` | userId | notification | userId, matchesPlayed, wins, mvpCount, reliabilityScore (null sous 3 matchs) — produit depuis SCRUM-166, un par joueur touché | |

## 4. Exemple de chaîne : le parcours « groupe d'amis »

```mermaid
sequenceDiagram
  participant M as match-service
  participant V as venue-service
  participant P as payment-service
  participant N as notification-service
  M->>V: POST /api/v1/slot-reservations (synchrone)
  V-->>M: 201 réservé
  V--)M: slot.reserved
  M--)P: match.created
  M--)N: match.created
  P--)M: payment.completed ou payment.on_site_accepted
  M--)N: match.confirmed
  M--)N: match.teams_split (sur place)
```

## 5. Points à confirmer en relecture

1. **Consommateurs par topic.** La conception donne les consommateurs par service producteur ; leur répartition topic par topic ci-dessus est déduite des parcours. Chaque responsable de service vérifie sa ligne.
2. **Libération du créneau à l'annulation.** Tranché (SCRUM-25) : venue-service consomme `match.cancelled` et libère le créneau, sans appel synchrone de match vers venue ; il publie ensuite `slot.released`. Fait dans SCRUM-76 : topics `match.cancelled` et `payment.refunded` (et leurs `.dlt`) ajoutés à `create-topics.sh` ; payment-service consomme aussi `match.cancelled` et rembourse un paiement en ligne (COMPLETED), une seule fois par événement. `reason` vaut `ORGANIZER_CANCELLED` (code fixe, jamais de texte libre).
3. **Montants.** L'exemple de la conception écrit `300` ; ce catalogue suit la convention des contrats d'API (centimes : `30000`).

## 6. Historique des changements

| Version | Changement | Raison |
|---|---|---|
| 1.8 | `identity.password_reset_requested` produit par identity-service (mot de passe oublié) ; topic et `.dlt` dans `create-topics.sh`. Consommé par notification-service, qui envoie le code par e-mail. | Réinitialiser son mot de passe. Nouvel événement : aucun consommateur existant touché. |
| 1.7 | `venue.application_approved` et `venue.application_rejected` produits par venue-service quand un administrateur valide ou refuse un dossier (SCRUM-137) ; topics et `.dlt` dans `create-topics.sh`. La validation écrit aussi `venue.created` (terrain créé), dans la même transaction. Consommés par identity-service : rôle VENUE_MANAGER à la validation, managerStatus à jour dans les deux cas. | L'administrateur juge les dossiers de terrain. Nouveaux événements : aucun consommateur existant touché. |
| 1.6 | `venue.application_submitted` produit par venue-service à l'envoi d'un dossier de terrain (SCRUM-144) ; topic et `.dlt` dans `create-topics.sh`. Consommé par identity-service, qui passe le compte en `managerStatus = PENDING`. | Un propriétaire envoie son dossier pour devenir gérant. Nouvel événement : aucun consommateur existant touché. |
| 1.5 | `identity.email_verification_requested` (nouveau) ; champ `email` ajouté à `user.registered` (SCRUM-131). | Inscription v2 : e-mail vérifié par code avant la première connexion. Nouvel événement et ajout de champ : aucun consommateur existant cassé. |
| 1.4 | Champ facultatif `correlationId` (UUID) dans l'enveloppe, rempli par `libs/events` depuis le MDC de la requête (SCRUM-89). Absent du JSON quand il n'y en a pas. | Suivre une requête d'un service à l'autre à travers l'outbox et Kafka. Ajout d'un champ facultatif : compatible avec tous les consommateurs (règle d'évolution). |
| 1.3 | `match.join_requested` et `match.join_accepted` produits par match-service (SCRUM-79) ; topics et `.dlt` dans `create-topics.sh`. L'acceptation ne publie **pas** `match.participant_added` : notification-service doit consommer `match.join_accepted` pour prévenir le joueur accepté. | Un joueur demande une place, l'organisateur accepte. Nouveaux événements : aucun consommateur existant touché. |
| 1.2 | `match.spots_opened` produit par match-service (SCRUM-78) ; topic et `.dlt` ajoutés à `create-topics.sh`. Aucun consommateur ce sprint (search-service n'existe pas, ADR-012). | L'organisateur ouvre des places pour compléter son groupe. Nouvel événement : aucun consommateur existant n'est touché (`match.participant_added` et `match.confirmed` inchangés pour notification). |
| 1.1 | Champ `acceptsOnSitePayment` (booléen) ajouté dans `match.created` | payment-service doit savoir si le terrain accepte le paiement sur place (SCRUM-62). match-service le reçoit de venue dans la réponse de réservation. Ajout de champ : compatible avec les consommateurs existants. |
