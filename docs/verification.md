# Matrice de vérification — TeamSlot

| | |
|---|---|
| **Ticket** | SCRUM-158 (PO : Laila) |
| **Version** | 1.1 — 12 décembre 2026, Sprint 4 (preuves sur le staging pendant le gel) |
| **Règle** | Chaque user story livrée a sa preuve. Une ligne sans preuve est un critère à prouver, ou une limite à présenter honnêtement à la soutenance. |

**Où trouver les preuves**

- **CI** : chaque PR fait tourner les tests du service ou du front touché ; le `ci-gate` (SCRUM-130) refuse la fusion si l'un d'eux échoue.
- **E2E** : `deploy/e2e/parcours-match.sh` rejoue le parcours par la passerelle après chaque déploiement (Job PostSync, SCRUM-124). Les étapes sont citées par leur numéro (`== 4 quater.`).
- **deploy/staging** : statut écrit par Argo CD sur le commit GitHub (SCRUM-113) : vert si le déploiement, le test de fumée et l'E2E ont réussi. Depuis le 15/12, il vient du **k3d de secours** seulement (l'Argo CD d'AKS n'écrit pas de statut) : sur AKS, la preuve est l'état Synced/Healthy et les Jobs réussis dans l'Argo CD d'AKS.
- **Staging** : preuve faite sur le staging officiel de la démo. Jusqu'au 15/12 : le cluster k3d d'Amira (décision d'équipe du 10/12). Depuis le 15/12 : **AKS** (SCRUM-45 validé : Argo CD, smoke-test, E2E, ZAP ; décision de Laila), le k3d restant le secours. La colonne indique le cluster quand ce n'est pas évident. Date et nature de la preuve ; les captures sont jointes au ticket Jira.
- **E2E 11/12** : run manuel du parcours complet sur le staging, script de `main`, **90 OK / 0 KO** (lancé par Amira, extrait de l'étape 9 dans SCRUM-144).

---

## 1. Parcours joueur

| User story | Critère vérifié | Preuve automatique | Où | Staging |
|---|---|---|---|---|
| SCRUM-57 S'inscrire et se connecter | Inscription, connexion, mauvais mot de passe sans indiquer si le compte existe | `AuthApiTests`, `Auth.test.tsx` (teamslot) | CI identity, CI teamslot ; E2E « 1. » | E2E 11/12 |
| SCRUM-132/133/135 Inscription v2 et e-mail vérifié | Code à 6 chiffres, connexion refusée tant que l'e-mail n'est pas vérifié | `VerificationEmailApiTests`, `EmailVerificationTests` | CI identity, CI notification | |
| SCRUM-138 Lister les terrains publiés | Liste paginée, plus de liste écrite en dur | `ListeTerrainsTests`, `Terrains.test.tsx` | CI venue, CI teamslot ; E2E « 1b. » | E2E 11/12 ; parcours dans apps/teamslot 10/12 (SCRUM-153, Terminé) |
| SCRUM-58 Voir les créneaux d'un terrain | Créneaux libres et pris d'une date, prix du serveur | `SlotsApiTests`, `Terrains.test.tsx` (créneaux) | CI venue, CI teamslot ; E2E « 2. » | E2E 11/12 ; parcours dans apps/teamslot 10/12 (SCRUM-153, Terminé) |
| SCRUM-59 Réserver et créer le match | Un créneau ne se réserve qu'une fois ; aucun montant envoyé par le client | `ReservationApiTests`, `MatchCreationTests`, `Reservation.test.tsx` | CI venue, match, teamslot ; E2E « 3. » | E2E 11/12 ; parcours dans apps/teamslot 10/12 (SCRUM-153, Terminé) |
| SCRUM-97 Créneau déjà commencé | 409 `slot-already-started` avec un message précis | `ReservationApiTests`, `Reservation.test.tsx` (409) | CI venue, CI teamslot | parcours 10/12 : créneaux commencés indisponibles (SCRUM-153) |
| SCRUM-60 Ajouter mes amis | Ami par surnom, invité sans téléphone ni e-mail | `ParticipantTests` | CI match ; E2E « 4. », « 7. » | E2E 11/12 |
| SCRUM-62 Payer en ligne ou sur place | Paiement sans montant envoyé ; sur place refusé si le terrain ne l'accepte pas | `PaymentApiTests`, `MatchCreatedConsumerTests`, `Reservation.test.tsx` (paiement) | CI payment, CI teamslot ; E2E « 5. » | E2E 11/12 ; parcours dans apps/teamslot 10/12 (SCRUM-153, Terminé) |
| SCRUM-61 Répartir les équipes | Tirage seulement pour un match CONFIRMED | `TeamSplitTests`, `PaymentEventsConsumerTests` | CI match ; E2E « 6. » | E2E 11/12 |
| SCRUM-78 Ouvrir des places | 10 joueurs au plus | `OpenSpotsTests` | CI match ; E2E « 4 bis. » | E2E 11/12 |
| SCRUM-118 Matchs ouverts | Seuls les matchs publics avec des places | `OpenMatchesTests` | CI match ; E2E « 4 ter. » | E2E 11/12 |
| SCRUM-79 Rejoindre un match | Demande, acceptation, match complet → 409 | `JoinMatchTests` | CI match ; E2E « 4 quater. » | E2E 11/12 |
| SCRUM-77 Mes matchs à venir | Je ne vois pas les matchs des autres | `MyMatchesTests`, `PlateformeJoueur2.test.tsx` « Mes matchs » (teamslot) | CI match ; E2E « 4 quinquies. » | E2E 11/12 |
| SCRUM-76 Annuler un match | Créneau libéré, paiement en ligne remboursé, une seule fois par événement | `CancelMatchTests`, `MatchCancelledConsumerTests` (venue, payment) | CI match, venue, payment ; E2E « 8. » | E2E 11/12 |
| SCRUM-81 Être prévenu | Notification quand on m'ajoute à un match | `NotificationConsumerTests`, `NotificationApiTests`, `PlateformeJoueur2.test.tsx` « Notifications » (teamslot) | CI notification, CI teamslot ; E2E « 7 bis. » | E2E 11/12 |
| SCRUM-95 Mon profil | Modifier son surnom seulement | `ProfilApiTests`, `PlateformeJoueur2.test.tsx` « Mon profil » (teamslot) | CI identity | |
| SCRUM-82 Chercher un joueur | 30 requêtes/min, réponse minimale (surnom seulement) | `RechercheJoueursApiTests` | CI identity | |

### Ajouts en local (pas encore sur le staging, sauf mention contraire)

| User story | Critère vérifié | Preuve automatique | Où |
|---|---|---|---|
| SCRUM-61 Répartir les équipes depuis l'écran | Organisateur seulement, match confirmé et pas commencé ; refus du serveur affiché (le service est déjà sur le staging) | `Repartition.test.tsx` (teamslot), `matchs.test.tsx` (mobile) | CI teamslot, CI mobile |
| SCRUM-80 Rejoindre une équipe, changer de capitaine | Équipe montrée avant l'envoi de la demande ; brassard transmis après confirmation | `Equipes.test.tsx`, `equipes.test.tsx` (mobile) | CI teamslot, CI mobile |
| SCRUM-166 Fiabilité d'un joueur qui demande une place | Une seule requête pour tous les joueurs ; jamais le détail des absences d'un autre | `Repartition.test.tsx`, `matchs.test.tsx`, `compte.test.tsx` (mobile) | CI teamslot, CI mobile |
| SCRUM-51 Discussions sur mobile | Non-participant refusé (403) ; renvoi sans doublon après un échec | `discussions.test.tsx` (mobile) | CI mobile |
| SCRUM-53 Recherche à proximité sur mobile | Position demandée à l'appui, arrondie avant l'envoi ; refus sans aucun appel | `discussions.test.tsx` (mobile) | CI mobile |

## 2. Parcours propriétaire et gérant

| User story | Critère vérifié | Preuve automatique | Où | Staging |
|---|---|---|---|---|
| SCRUM-136/140 Compte simple, plateforme propriétaire | Un compte non validé n'ouvre jamais l'espace gérant | `RoleDansLeJetonTests`, `App.test.tsx` (gerant) | CI identity, CI gerant | |
| SCRUM-144 Dossier de terrain | Autre compte → 404 ; sans jeton → 401 ; exécutable renommé → 400 ; 6 Mo → 400 ; 7ᵉ photo → 400 ; envoi sans patente → 409 | `DossierTerrainTests` (12 tests, PostgreSQL et MinIO réels) | CI venue | E2E « 9. » 11/12 : sans jeton 401, envoi sans patente 409 |
| SCRUM-144 Dossier de terrain | EXIF (position GPS) effacé de la photo stockée | `DossierTerrainTests.photo_avec_gps_stockee_sans_exif` | CI venue | E2E « 9. » 11/12 : photo 201 (nettoyée), stockée dans Garage |
| SCRUM-144 Dossier de terrain | Patente jamais publique : lien présigné, 403 sans signature | `DossierTerrainTests.lien_de_patente_…` | CI venue | E2E « 9. » 11/12 : 403 sans signature, lisible avec le lien signé |
| SCRUM-144 Dossier de terrain | Envoi → `EN_ATTENTE`, événement dans l'outbox, compte en `PENDING` (rôle toujours PLAYER) | `DossierTerrainTests`, `DemandeGerantConsumerTests` | CI venue, CI identity | E2E « 9. » 11/12 : EN_ATTENTE, PENDING, toujours PLAYER ; dossier envoyé depuis apps/gerant le 12/12 |
| SCRUM-74 Publier un terrain et ses créneaux | Joueur → 403 ; créneaux qui se chevauchent → 409 | `PublicationTerrainTests` | CI venue | |
| SCRUM-139 Voir les réservations de mon terrain | Gérant d'un autre terrain → 403 ; aucune donnée personnelle de joueur | `ReservationsGerantTests` | CI venue | |
| SCRUM-75 Confirmer l'encaissement sur place | Seul le gérant du terrain confirme | `EncaissementSurPlaceTests` | CI payment | |
| SCRUM-137 Valider ou refuser un dossier | Seul `ADMIN` accède aux routes : sans jeton → 401 ; joueur ou gérant → 403 ; personne ne juge son propre dossier → 403 ; brouillon introuvable comme un dossier inconnu → 404 | `AdministrationDossiersTests` | CI venue | |
| SCRUM-137 Valider ou refuser un dossier | Valider publie le terrain, une seule fois : 2ᵉ validation → 409, un seul terrain et un seul événement ; refus avec un motif que le propriétaire lit puis corrige | `AdministrationDossiersTests` | CI venue | |
| SCRUM-137 Valider ou refuser un dossier | Dossier validé → rôle `VENUE_MANAGER` une seule fois ; refusé → `REJECTED`, le compte reste joueur | `DemandeGerantConsumerTests` | CI identity | |
| SCRUM-137 Valider ou refuser un dossier | Rôle `ADMIN` seulement pour une adresse vérifiée de `TEAMSLOT_ADMIN_EMAILS`, recalculé à chaque émission de jeton (connexion et renouvellement) | `AdministrateursTests` | CI identity | AKS, 16/12 21:49 UTC : compte admin de démo, `GET /api/v1/admin/venue-applications` → 200 (403 avant le Secret scellé `identity-admins`, #373) ; journal d'identity-service : « 1 adresse(s) d'administrateur configurée(s) » sur AKS et le k3d. k3d : compte de démo à créer (base séparée) |
| SCRUM-141 Espace gérant : mon terrain, créneaux, réservations | Un compte gérant sans dossier validé n'a aucun terrain et ne déclenche aucun autre appel ; heures publiées en UTC à partir de l'heure du Maroc ; chevauchement (409) et terrain d'un autre gérant (403) expliqués ; encaissement seulement après confirmation | `EspaceGerant.test.tsx` (gerant), `ReservationsGerantTests` (venue) | CI gerant, CI venue | |
| SCRUM-146 Formulaire du dossier de terrain | Fichier de plus de 5 Mo ou d'un autre type refusé sans appel au serveur ; 6 photos au plus ; envoi incomplet (409) → retour à l'étape qui manque ; dossier envoyé non modifiable ; carte OpenStreetMap avec attribution et Referer limité à l'origine | `InscrireMonTerrain.test.tsx`, `regles.test.ts`, `gardeFou.test.ts` (gerant) | CI gerant | |

## 3. Contrôles DevSecOps (critères transverses)

| Contrôle | Critère vérifié | Preuve automatique | Où | Staging |
|---|---|---|---|---|
| JWT vérifié partout (SCRUM-67, SCRUM-87) | Sans jeton → 401 dans la passerelle et dans chaque service | `SecuriteTests` (venue, match, payment, notification) | CI ; test de fumée | E2E 11/12 : 401 sans jeton à chaque étape (match, notifications, dossier) |
| Secrets (SCRUM-17) | Aucun secret dans le dépôt | gitleaks sur chaque PR | CI | |
| Dépendances et images (SCRUM-21, SCRUM-85) | Aucune faille HIGH ou CRITICAL corrigeable | Trivy fichiers + image ; corrigé le 4/12 : #262 (react-router), #264 (busybox, openssl) ; le 10/12 : #281 (sqlite-libs) | CI | |
| Qualité (SCRUM-20) | Security Rating A, Reliability A sur le code nouveau | SonarCloud (corrections de #265 sans « Accepted ») | CI | |
| Images signées (SCRUM-104, SCRUM-105) | Déploiement refusé pour une image mal signée ; SBOM attachée | cosign verify dans `frontend-app.yml` et `java-service.yml` | CI (job image, deploy-staging) | |
| Manifestes (SCRUM-127) | Pas de conteneur root, ressources limitées | kube-linter | CI | |
| Réseau (SCRUM-125) | Tout refusé par défaut, ouvert flux par flux | `network-policies.yaml` | staging | E2E 11/12 : un pod non autorisé ne joint pas Garage (SCRUM-145) |
| Pod Security (SCRUM-126) | Namespace staging en « restricted » | `namespace.yaml` | staging | |
| En-têtes HTTP (SCRUM-120) | CSP `default-src 'self'`, HSTS, COOP/COEP | `nginx.conf.template` ; `gardeFou.test.ts` (teamslot, gerant) | CI ; ZAP | |
| Scan dynamique (SCRUM-129) | 0 High, 0 Medium | ZAP authentifié (`zap-staging.yml`) | rapport ZAP | |
| Relecture (SCRUM-158) | `deploy/` et `infra/` relus par Amira ou Sara | `.github/CODEOWNERS` + « Require review from Code Owners » | règles de `main` | actif depuis #282 (10/12) ; seul teamslot-ci-bot en exception (commits de déploiement) |
| Déploiement du gérant (SCRUM-142) | `apps/gerant` tourne sur le staging, non-root, lecture seule, sort seulement vers la passerelle | `deploy/k8s/overlays/staging/gerant.yaml`, `network-policies.yaml` (#308) | staging | 12/12 : dossier complet envoyé depuis le gérant (port-forward) |
| Paquets GHCR (SCRUM-142) | Accès Actions limité à Write | réglages des paquets `teamslot` et `gerant` | GitHub | |
| SIEM SCRUM-159 — collecte de la passerelle | Un accès sans jeton renvoie 401 et son journal arrive dans Elasticsearch | `teamslot-logs-staging`, `service.name=gateway`, `app.evenement=acces_refuse`, `app.statut=401` | [SCRUM-159 – capture Discover](https://aezbiri22.atlassian.net/browse/SCRUM-159?focusedCommentId=10404) | AKS, 15/12/2026 à 20 h 41 UTC |
| SIEM SCRUM-159 — R1 | 10 refus de connexion pour le même client (5 × 401, 5 × 429) | Une alerte Elastic Security à `20:53:11.809Z`, groupe `synthetic-r1`, seuil 10 | [Règle Kibana](https://teamslot-siem.tail4bd74d.ts.net:5601/app/security/rules/id/40ee953f-560e-408e-be47-ece64d1a198e) | Journaux synthétiques isolés, 15/12/2026 |
| SIEM SCRUM-159 — R1 sur journaux réels | Seuil de 10 refus par client sur 5 minutes | 1 alerte d’aperçu sur 19 refus pour un même client. Les 2 tentatives d’Amira sont regroupées séparément et ne déclenchent aucune alerte | [Preuve R1 dans Jira](https://aezbiri22.atlassian.net/browse/SCRUM-159?focusedCommentId=10415) | AKS, aperçu Kibana sur les journaux du 15/12/2026 |
| SIEM SCRUM-159 — R2 | 10 réponses 403 hors connexion pour le même client | Une alerte Elastic Security à `20:53:13.466Z`, groupe `synthetic-r2`, seuil 10 | [Règle Kibana](https://teamslot-siem.tail4bd74d.ts.net:5601/app/security/rules/id/89a99847-d2e4-4942-93ae-770caa1e3474) | Journaux synthétiques isolés, 15/12/2026 |
| SIEM SCRUM-159 — R3 | Opération sur un pod du namespace `staging` en dehors de l’automatisation | Une alerte Elastic Security à `20:53:16.475Z`, identité `synthetic-operator` | [Règle Kibana](https://teamslot-siem.tail4bd74d.ts.net:5601/app/security/rules/id/a6e933b0-be76-4daf-b6af-e92053b3f133) | Journal d’audit synthétique isolé, 15/12/2026 |

Les cas sous le seuil et les identités Kubernetes exclues n’ont produit aucune alerte pendant le test. Les trois règles de test ont été désactivées après validation. La capture Discover prouve la collecte réelle du 401. Les résultats d’Elastic Security prouvent les conditions de détection sur des données synthétiques. La capture groupée des trois alertes est jointe à [SCRUM-159](https://aezbiri22.atlassian.net/browse/SCRUM-159?focusedCommentId=10405).

Le 16/12/2026, la chaîne Azure Monitor, Blob Storage, AzCopy, Filebeat et Elasticsearch a indexé 332 événements d’audit du namespace staging. Deux événements rejoués ont conservé deux documents au total. Les 12 documents concernant des Secrets ne contenaient aucun corps de requête ou de réponse, URI, IP source ni message brut. Les règles R1, R2 et R3 sont actives sur les index du staging et leurs dernières exécutions ont réussi. Le dry-run serveur autorisé par Amira dans staging a produit une trace d’audit à 15:34:10.532 UTC et une alerte R3 à 15:44:28.333 UTC. L’alerte référence ce document d’audit. [Preuve R3 dans Jira](https://aezbiri22.atlassian.net/browse/SCRUM-159?focusedCommentId=10411). [Résultats de l’ingestion dans Jira](https://aezbiri22.atlassian.net/browse/SCRUM-159?focusedCommentId=10410)

**SCRUM-161** — Le test synthétique Fluent Bit a produit huit documents pour la
passerelle, les cinq services et Argo CD, sans champ privé en sortie. Le parcours
jusqu’à Kibana reste à vérifier sur AKS pour les nouvelles sources.

Le service de rétention applicative de sept jours est actif sur la VM. Le test
isolé a supprimé un document expiré et conservé un document récent. La première
exécution sur staging a trouvé zéro document expiré. Aucune réponse 403 éligible
à R2 n’a été trouvée dans les journaux réels déjà indexés lors du contrôle.

## 4. Limites connues (à présenter honnêtement)

- **SIEM (SCRUM-159)** — R1 a déclenché sur des journaux synthétiques et dans un aperçu historique sur des journaux réels du staging (SCRUM-149). R2 a déclenché sur des journaux synthétiques. Sa validation sur des journaux réels est reportée à SCRUM-161. R3 a déclenché sur une requête d’audit AKS réelle (dry-run serveur).
- **Collecte et rétention applicatives** — La collecte des événements d’Argo CD et des autres services est préparée dans SCRUM-161. Les preuves réelles dépendent du déploiement sur AKS. La rétention applicative est de sept jours pendant l’exploitation de la VM SIEM, dont la suppression est prévue le 15 janvier 2027. Les journaux d’audit AKS ont une rétention de sept jours. [Suivi SCRUM-161](https://aezbiri22.atlassian.net/browse/SCRUM-161)
- **Kafka remis à zéro, aucune alerte** — Les topics Kafka ne sont créés que par le hook PostSync `kafka-topics` d'Argo CD. Le 16/12, après la réparation du disque de Kafka sur AKS (#345), aucun topic n'existait : les événements restaient dans les outbox (code de vérification jamais envoyé), sans erreur visible pour l'utilisateur ni alerte pour l'équipe. Corrigé le jour même, sur AKS et sur le k3d. Rien ne prévient encore quand une outbox grossit sans pouvoir publier : il faudrait une alerte sur le nombre d'événements en attente. Correction attendue après une remise à zéro : resynchroniser Argo CD (`docs/azure.md`, section 6).

- **Staging Azure** : AKS est le staging officiel de la démo depuis le 15/12 (SCRUM-45 validé : Argo CD, smoke-test, E2E, ZAP ; décision de Laila), le k3d d'Amira est le secours. Les preuves faites avant le 15/12 l'ont été sur le k3d. Le statut `deploy/staging` des commits vient encore du k3d seulement (pas de notifications sur AKS, choix gardé jusqu'à la démo) ; les deux clusters ont des données séparées (comptes de démo à créer sur chacun).
- **Accès au staging** : la plateforme joueur passe par l'Ingress (#291) ; `apps/gerant` n'a pas d'Ingress pendant le gel (il faut un sous-domaine) et se teste par port-forward, donc **pas encore de scan ZAP sur le gérant** (SCRUM-142, reporté après le gel). Les preuves de ce sprint ont été faites par une session SSH sur le PC d'Amira : en production, chaque membre aurait son propre compte Kubernetes en lecture seule.
- **Stockage des fichiers** : Garage remplace MinIO (dépôt GitHub de MinIO archivé le 25/04/2026, plus d'images Docker officielles depuis octobre 2025). Garage n'est pas exposé au navigateur : les photos envoyées ne s'affichent pas dans le front sur le staging. Les tests de CI utilisent toujours `cgr.dev/chainguard/minio` épinglée par empreinte.
- **E2E automatique** : le Job peut démarrer avant que les règles réseau et les nouveaux pods soient prêts ; l'étape 9 a été prouvée par un run manuel (11/12). Les logs du Job sont supprimés au bout d'1 h (`ttlSecondsAfterFinished`) : une preuve doit être copiée tout de suite. L'étape 9 reste en mode `DOSSIER=auto` (ignorée si le stockage répond 503).
- **Photos de plus de 1 Mo** : la limite nginx du gérant est passée à 6 Mo (#281), mais l'envoi d'une photo de plus de 1 Mo n'a pas été vérifié sur le staging.
- **Paiement** : Stripe Checkout en **mode test** en local (SCRUM-167, `docs/paiement-stripe.md`), aucun argent réel. Sur le staging, Stripe n'est pas configuré : le paiement en ligne y reste **simulé**.
- **Services facultatifs** : équipes (SCRUM-80), discussions (SCRUM-51), recherche à proximité (SCRUM-53) et statistiques (SCRUM-166) fonctionnent en local, **pas sur le staging**. Leurs manifestes sont prêts mais inactifs (`deploy/k8s/components/services-facultatifs`).
- **Application mobile** (SCRUM-163) : pas de carte dans la recherche, discussions relues toutes les 5 secondes, pas de notifications push. APK de démo signé avec la clé de debug, non publié sur un store.
- **Arrêt de nuit d'Azure** (SCRUM-152, SCRUM-160) : les horaires du workflow `marche-arret` partaient avec 16 à 21 h de retard (constat du 15/12, aucun arrêt effectif ; coût mesuré ~0,45 $/jour). SCRUM-160 prévoyait de planifier l'arrêt dans Azure, mais l'abonnement étudiant refuse Azure Automation dans toutes les régions et l'arrêt automatique DevTestLab en denmarkeast (applies du 17/12, rien créé) : `marche-arret` passe donc **chaque heure** et agit selon l'heure réelle du run (VM à 22 h, cluster de 23 h à 7 h, démarrage de 8 h à 10 h UTC). Critère : 2 nuits vérifiées dans le journal d'activité (`Stop`/`Start` du cluster, `Deallocate` de la VM).
- **Alertes de crédits** (SCRUM-40) : budget et alertes configurés (25, 50, 80 % et prévision à 100 %, envoyées à Aya et Sara), mais **aucune alerte de test n'a été envoyée** (décision d'équipe du 15/12, manque de temps) : la réception n'est pas prouvée.
- **Defender for Cloud** (SCRUM-40) : niveau gratuit seulement (aucun plan payant). Au 16/12, Azure n'avait encore évalué aucune ressource (« 0 ressource évaluée ») : **pas de score ni de recommandation « Élevée » à présenter**. Captures à ajouter dès que le score existe. Liste des ressources vérifiée (rien hors de `rg-teamslot-staging`, `rg-teamslot-siem`, du groupe `MC_…` d'AKS et de `NetworkWatcherRG`) ; l'IP publique du groupe `MC_…` ne sert qu'au trafic sortant (aucun Service LoadBalancer).
- **Correctif provisoire** : `apk upgrade` de busybox, openssl et sqlite-libs dans les 7 Dockerfiles Java (#264, #281), à retirer avec une nouvelle empreinte de `eclipse-temurin:21-jre-alpine`.
- **Dependabot** : 5 PR de GitHub Actions laissées ouvertes pendant le gel, à traiter ensuite avec l'approbation de Sara ou d'Amira.
- **Traçabilité Jira** : le connecteur Jira de l'équipe est branché sur le compte de Laila ; les commentaires des autres membres apparaissent sous son nom (préfixés par « (Aya) », etc.).
- **Exception de relecture** : `teamslot-ci-bot` peut écrire sur `main` sans relecture (commits de déploiement) ; si sa clé fuitait, elle permettrait de contourner la relecture.
