# Matrice de vérification — TeamSlot

| | |
|---|---|
| **Ticket** | SCRUM-158 (PO : Laila) |
| **Version** | 1.0 — 4 décembre 2026, Sprint 4 |
| **Règle** | Chaque user story livrée a sa preuve. Une ligne sans preuve est un critère à prouver, ou une limite à présenter honnêtement à la soutenance. |

**Où trouver les preuves**

- **CI** : chaque PR fait tourner les tests du service ou du front touché ; le `ci-gate` (SCRUM-130) refuse la fusion si l'un d'eux échoue.
- **E2E** : `deploy/e2e/parcours-match.sh` rejoue le parcours par la passerelle après chaque déploiement (Job PostSync, SCRUM-124). Les étapes sont citées par leur numéro (`== 4 quater.`).
- **deploy/staging** : statut écrit par Argo CD sur le commit GitHub (SCRUM-113) : vert si le déploiement, le test de fumée et l'E2E ont réussi.
- **Staging Azure** : colonne à remplir pendant la semaine du gel (11 → 13/12), avec la date et le lien du statut ou de la capture.

---

## 1. Parcours joueur

| User story | Critère vérifié | Preuve automatique | Où | Staging Azure |
|---|---|---|---|---|
| SCRUM-57 S'inscrire et se connecter | Inscription, connexion, mauvais mot de passe sans indiquer si le compte existe | `AuthApiTests`, `Auth.test.tsx` (teamslot) | CI identity, CI teamslot ; E2E « 1. » | |
| SCRUM-132/133/135 Inscription v2 et e-mail vérifié | Code à 6 chiffres, connexion refusée tant que l'e-mail n'est pas vérifié | `VerificationEmailApiTests`, `EmailVerificationTests` | CI identity, CI notification | |
| SCRUM-138 Lister les terrains publiés | Liste paginée, plus de liste écrite en dur | `ListeTerrainsTests`, `Terrains.test.tsx` | CI venue, CI teamslot ; E2E « 1b. » | |
| SCRUM-58 Voir les créneaux d'un terrain | Créneaux libres et pris d'une date, prix du serveur | `SlotsApiTests`, `Terrains.test.tsx` (créneaux) | CI venue, CI teamslot ; E2E « 2. » | |
| SCRUM-59 Réserver et créer le match | Un créneau ne se réserve qu'une fois ; aucun montant envoyé par le client | `ReservationApiTests`, `MatchCreationTests`, `Reservation.test.tsx` | CI venue, match, teamslot ; E2E « 3. » | |
| SCRUM-97 Créneau déjà commencé | 409 `slot-already-started` avec un message précis | `ReservationApiTests`, `Reservation.test.tsx` (409) | CI venue, CI teamslot | |
| SCRUM-60 Ajouter mes amis | Ami par surnom, invité sans téléphone ni e-mail | `ParticipantTests` | CI match ; E2E « 4. », « 7. » | |
| SCRUM-62 Payer en ligne ou sur place | Paiement sans montant envoyé ; sur place refusé si le terrain ne l'accepte pas | `PaymentApiTests`, `MatchCreatedConsumerTests`, `Reservation.test.tsx` (paiement) | CI payment, CI teamslot ; E2E « 5. » | |
| SCRUM-61 Répartir les équipes | Tirage seulement pour un match CONFIRMED | `TeamSplitTests`, `PaymentEventsConsumerTests` | CI match ; E2E « 6. » | |
| SCRUM-78 Ouvrir des places | 10 joueurs au plus | `OpenSpotsTests` | CI match ; E2E « 4 bis. » | |
| SCRUM-118 Matchs ouverts | Seuls les matchs publics avec des places | `OpenMatchesTests` | CI match ; E2E « 4 ter. » | |
| SCRUM-79 Rejoindre un match | Demande, acceptation, match complet → 409 | `JoinMatchTests` | CI match ; E2E « 4 quater. » | |
| SCRUM-77 Mes matchs à venir | Je ne vois pas les matchs des autres | `MyMatchesTests`, `PlateformeJoueur2.test.tsx` « Mes matchs » (teamslot) | CI match ; E2E « 4 quinquies. » | |
| SCRUM-76 Annuler un match | Créneau libéré, paiement en ligne remboursé, une seule fois par événement | `CancelMatchTests`, `MatchCancelledConsumerTests` (venue, payment) | CI match, venue, payment ; E2E « 8. » | |
| SCRUM-81 Être prévenu | Notification quand on m'ajoute à un match | `NotificationConsumerTests`, `NotificationApiTests`, `PlateformeJoueur2.test.tsx` « Notifications » (teamslot) | CI notification, CI teamslot ; E2E « 7 bis. » | |
| SCRUM-95 Mon profil | Modifier son surnom seulement | `ProfilApiTests`, `PlateformeJoueur2.test.tsx` « Mon profil » (teamslot) | CI identity | |
| SCRUM-82 Chercher un joueur | 30 requêtes/min, réponse minimale (surnom seulement) | `RechercheJoueursApiTests` | CI identity | |

## 2. Parcours propriétaire et gérant

| User story | Critère vérifié | Preuve automatique | Où | Staging Azure |
|---|---|---|---|---|
| SCRUM-136/140 Compte simple, plateforme propriétaire | Un compte non validé n'ouvre jamais l'espace gérant | `RoleDansLeJetonTests`, `App.test.tsx` (gerant) | CI identity, CI gerant | |
| SCRUM-144 Dossier de terrain | Autre compte → 404 ; sans jeton → 401 ; exécutable renommé → 400 ; 6 Mo → 400 ; 7ᵉ photo → 400 ; envoi sans patente → 409 | `DossierTerrainTests` (12 tests, PostgreSQL et MinIO réels) | CI venue | |
| SCRUM-144 Dossier de terrain | EXIF (position GPS) effacé de la photo stockée | `DossierTerrainTests.photo_avec_gps_stockee_sans_exif` | CI venue | |
| SCRUM-144 Dossier de terrain | Patente jamais publique : lien présigné, 403 sans signature | `DossierTerrainTests.lien_de_patente_…` | CI venue | |
| SCRUM-144 Dossier de terrain | Envoi → `EN_ATTENTE`, événement dans l'outbox, compte en `PENDING` (rôle toujours PLAYER) | `DossierTerrainTests`, `DemandeGerantConsumerTests` | CI venue, CI identity | |
| SCRUM-74 Publier un terrain et ses créneaux | Joueur → 403 ; créneaux qui se chevauchent → 409 | `PublicationTerrainTests` | CI venue | |
| SCRUM-139 Voir les réservations de mon terrain | Gérant d'un autre terrain → 403 ; aucune donnée personnelle de joueur | `ReservationsGerantTests` | CI venue | |
| SCRUM-75 Confirmer l'encaissement sur place | Seul le gérant du terrain confirme | `EncaissementSurPlaceTests` | CI payment | |
| SCRUM-137 Valider ou refuser un dossier (Sara) | | | | |
| SCRUM-141 Espace gérant : mon terrain, créneaux, réservations | Un compte gérant sans dossier validé n'a aucun terrain et ne déclenche aucun autre appel ; heures publiées en UTC à partir de l'heure du Maroc ; chevauchement (409) et terrain d'un autre gérant (403) expliqués ; encaissement seulement après confirmation | `EspaceGerant.test.tsx` (gerant), `ReservationsGerantTests` (venue) | CI gerant, CI venue | |
| SCRUM-146 Formulaire du dossier de terrain | Fichier de plus de 5 Mo ou d'un autre type refusé sans appel au serveur ; 6 photos au plus ; envoi incomplet (409) → retour à l'étape qui manque ; dossier envoyé non modifiable ; carte OpenStreetMap avec attribution et Referer limité à l'origine | `InscrireMonTerrain.test.tsx`, `regles.test.ts`, `gardeFou.test.ts` (gerant) | CI gerant | |

## 3. Contrôles DevSecOps (critères transverses)

| Contrôle | Critère vérifié | Preuve automatique | Où | Staging Azure |
|---|---|---|---|---|
| JWT vérifié partout (SCRUM-67, SCRUM-87) | Sans jeton → 401 dans la passerelle et dans chaque service | `SecuriteTests` (venue, match, payment, notification) | CI ; test de fumée | |
| Secrets (SCRUM-17) | Aucun secret dans le dépôt | gitleaks sur chaque PR | CI | |
| Dépendances et images (SCRUM-21, SCRUM-85) | Aucune faille HIGH ou CRITICAL corrigeable | Trivy fichiers + image ; corrigé le 4/12 : #262 (react-router), #264 (busybox, openssl) | CI | |
| Qualité (SCRUM-20) | Security Rating A, Reliability A sur le code nouveau | SonarCloud (corrections de #265 sans « Accepted ») | CI | |
| Images signées (SCRUM-104, SCRUM-105) | Déploiement refusé pour une image mal signée ; SBOM attachée | cosign verify dans `frontend-app.yml` et `java-service.yml` | CI (job image, deploy-staging) | |
| Manifestes (SCRUM-127) | Pas de conteneur root, ressources limitées | kube-linter | CI | |
| Réseau (SCRUM-125) | Tout refusé par défaut, ouvert flux par flux | `network-policies.yaml` | staging | |
| Pod Security (SCRUM-126) | Namespace staging en « restricted » | `namespace.yaml` | staging | |
| En-têtes HTTP (SCRUM-120) | CSP `default-src 'self'`, HSTS, COOP/COEP | `nginx.conf.template` ; `gardeFou.test.ts` (teamslot, gerant) | CI ; ZAP | |
| Scan dynamique (SCRUM-129) | 0 High, 0 Medium | ZAP authentifié (`zap-staging.yml`) | rapport ZAP | |
| Relecture (SCRUM-158) | `deploy/` et `infra/` relus par Amira ou Sara | `.github/CODEOWNERS` + « Require review from Code Owners » | règles de `main` | |
| Paquets GHCR (SCRUM-142) | Accès Actions limité à Write | réglages des paquets `teamslot` et `gerant` | GitHub | |

## 4. Limites connues (à présenter honnêtement)

- **Preuves en staging Azure** : la colonne est vide tant que le staging AKS n'est pas en place (SCRUM-45). Le staging k3d d'Amira reste le secours jusqu'à la soutenance.
- **Dossier de terrain sur le staging** : l'envoi de photos et de patentes répond 503 tant que MinIO n'est pas déployé (SCRUM-145). L'image `minio/minio` n'existe plus sur Docker Hub (septembre 2026) : les tests utilisent `cgr.dev/chainguard/minio` épinglée par empreinte.
- **Paiement** : simulé (pas de vrai prestataire de paiement).
- **Correctif provisoire** : `apk upgrade` de busybox et openssl dans les 7 Dockerfiles Java (#264), à retirer avec une nouvelle empreinte de `eclipse-temurin:21-jre-alpine`.
- **Test local** : `PageMatch.test.tsx` (apps/web) échoue sur un poste en UTC+1 (fuseau horaire), vert en CI ; `apps/web` a été retiré depuis (SCRUM-154).
