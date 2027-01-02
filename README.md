# TeamSlot

Réserver un terrain de proximité pour son groupe d'amis, compléter son équipe
ou défier d'autres équipes, sans appeler le gérant.

## Le problème
Aujourd'hui, réserver un terrain de proximité passe par un appel au gérant,
sans visibilité sur les créneaux libres ni sur les prix. Compléter une équipe
ou trouver un adversaire se fait au bouche-à-oreille.

## Ce que fait TeamSlot

Deux plateformes sur le même backend et les mêmes comptes :

- **Joueurs** (`frontend/apps/teamslot`) : trouver un terrain partout au Maroc, réserver un créneau d'1 h (prix
  calculé par le serveur, chasubles en option), ajouter ses amis au match, ouvrir des places aux joueurs du coin,
  demander à rejoindre un match ouvert, répartir les deux équipes, payer (en ligne ou sur place, par le responsable),
  recevoir des notifications, puis saisir le score et voter pour le joueur du match (MVP).
- **Gérants de terrain** (`frontend/apps/gerant`) : créer un compte, envoyer le dossier du terrain (description,
  localisation, photos, patente), puis, une fois le dossier validé, publier ses créneaux, voir ses réservations et
  confirmer les paiements reçus sur place.

Une **application mobile joueur** (`frontend/apps/mobile`, Expo, ADR-020) reprend les écrans de la plateforme joueur.

Quatre services facultatifs, livrés en local (profils docker-compose) et **pas encore déployés sur le staging**
(`deploy/k8s/components/services-facultatifs`) :

| Fonction | Service | Profil |
|---|---|---|
| Équipes et invitations (nécessaires aux défis entre équipes) | `team-service` | `teams` |
| Discussions des matchs | `messaging-service` | `chat` |
| Recherche à proximité, avec carte sur le web | `search-service` | `search` |
| Statistiques des joueurs et des équipes | `review-service` | `review` |

## Ce que l'équipe veut apprendre
- Microservices Spring Boot et Kafka, une base de données adaptée à chaque service
- CI/CD avec GitHub Actions, GitOps avec Argo CD, Kubernetes (k3d puis AKS sur Azure)
- Sécurité automatisée : Gitleaks, SonarCloud, Trivy, OWASP ZAP, signature des images (cosign), SBOM

## Stack
Java 21 · Spring Boot · Kafka · PostgreSQL · MongoDB · MySQL · Redis · Garage (S3) · React + TypeScript ·
Docker · Kubernetes (k3d, AKS) · Kustomize · Argo CD · Prometheus / Grafana · GitHub Actions / GHCR · Azure ·
Jira (Scrum)

## Architecture

```mermaid
flowchart LR
  J[Joueur] --> FJ["apps/teamslot<br/>(nginx)"]
  G[Gérant] --> FG["apps/gerant<br/>(nginx)"]
  FJ & FG -->|/api| GW["gateway<br/>vérifie les JWT"]
  GW --> ID["identity-service<br/>MySQL + Redis"]
  GW --> VE["venue-service<br/>PostgreSQL"]
  GW --> MA["match-service<br/>MongoDB"]
  GW --> PA["payment-service<br/>PostgreSQL"]
  GW --> NO["notification-service<br/>PostgreSQL"]
  VE --> S3[("Garage (S3)<br/>photos, patentes")]
  ID & VE & MA & PA & NO <-->|"événements (outbox)"| K[(Kafka)]
  subgraph Azure["Azure : groupe rg-teamslot-staging (AKS)"]
    FJ
    FG
    GW
    ID
    VE
    MA
    PA
    NO
    S3
    K
  end
  GH["GitHub Actions<br/>tests, Trivy, cosign, SBOM"] -->|"image@sha256"| GHCR[(GHCR)]
  GH -->|"commit du robot<br/>deploy/k8s/overlays/staging"| AR[Argo CD]
  AR --> Azure
```

- Chaque service a sa propre base (persistance polyglotte, ADR-017) et parle aux autres par des événements Kafka
  (`docs/events.md`, `docs/outbox-howto.md`).
- Le staging passe sur **Azure (AKS)** au Sprint 4 ; le cluster **k3d** d'Amira reste le secours. Accès, démarrage et arrêt,
  crédits : `docs/azure.md`.

## Lancer en local

Prérequis : Docker Desktop, Node.js 22, Git Bash (Windows).

1. **Secrets locaux** : copier `deploy/.env.example` en `deploy/.env`, puis remplir **chaque** valeur avec un secret
   généré sur ton PC (les commandes sont en commentaire dans le fichier). `deploy/.env` n'est jamais commité.
2. **Backend** (sous Windows, arrêter d'abord un MongoDB installé sur le PC, sinon il occupe le port 27017 :
   `Stop-Service MongoDB` dans PowerShell administrateur) :

   ```bash
   cd deploy
   docker compose up -d --build
   bash garage/init.sh          # une seule fois : espaces et clé du stockage des photos
   ```

3. **Fronts** :

   ```bash
   cd frontend/packages/shared && npm ci
   cd ../../apps/teamslot && npm ci && npm run dev     # plateforme joueur : http://localhost:5174
   cd ../gerant && npm ci && npm run dev               # plateforme gérant : http://localhost:5175
   ```

4. Les e-mails envoyés en local (code de vérification) se lisent dans Mailpit : http://localhost:8025

## Voir la CI/CD et ses preuves

| Quoi | Où |
|---|---|
| Tests, analyses et checks d'une PR | Onglet **Checks** de la PR ; `ci-gate` bloque la fusion si un check échoue |
| Déploiement sur le staging | Historique de `main` : commit `chore(deploy): staging <service> -> <commit>` et son statut **`deploy/staging`** (coche verte = déployé, test de fumée réussi). Détails : `docs/cd.md` |
| Signature des images et SBOM | Job `image` des workflows des services ; vérifiées avant le déploiement. Détails : `docs/cd.md` |
| Scan OWASP ZAP du staging | Run de `zap-staging.yml`, rubrique **Artifacts**, `zap-rapport-<n>` → `rapport.html`. Détails : `docs/zap.md` |
| Qualité et sécurité du code | SonarCloud (Quality Gate, Security Rating A exigé) |
| Preuve de chaque user story | `docs/verification.md` (matrice de vérification) |

Règle de `main` (ruleset `protect-main`) : PR obligatoire, 1 approbation, revue des propriétaires du code pour
`deploy/` et `infra/` (`.github/CODEOWNERS`), conversations résolues ; seul le robot de déploiement peut contourner.

## Équipe (Sprint 0)
| Chantier | Qui |
|---|---|
| A. Dépôt et CI | Sara |
| B. Cluster et GitOps | Amira |
| C. Contrats et cadrage | Laila |
| D. Squelette applicatif | Aya |

## Avant ton premier commit : activer Gitleaks (SCRUM-17)

Un secret (mot de passe, jeton, clé, URL de webhook) poussé sur GitHub est **compromis pour toujours** : il reste dans l'historique Git même après suppression. Gitleaks le bloque **avant** le commit, sur ton PC. La CI le vérifie aussi sur tout l'historique (`gitleaks.yml`), mais le plus tôt est le mieux.

Une seule fois, à la racine du dépôt :

```bash
pip install pre-commit      # ou : py -m pip install pre-commit (Windows)
pre-commit install          # branche le hook sur « git commit »
pre-commit run --all-files  # premier passage sur tout le dépôt (télécharge Gitleaks v8.30.0)
```

Ensuite, chaque `git commit` affiche `Detect hardcoded secrets ... Passed`. Si Gitleaks trouve un secret, **le commit est refusé** :
- retire le secret du fichier et remplace-le par une variable d'environnement ou un secret scellé ;
- ne contourne **jamais** le contrôle avec `git commit --no-verify` ;
- pour un faux positif, ajoute une exception **la plus étroite possible** dans `.gitleaks.toml`, avec une justification, et fais-la relire en PR.

La configuration est dans `.pre-commit-config.yaml` (version de Gitleaks) et `.gitleaks.toml` (règles et exceptions).

## Conventions techniques

Valables pour tous les services. En cas de doute, `services/service-template` fait foi.

### Ports locaux

| Composant | Port |
|---|---|
| gateway | 8080 |
| venue-service | 8081 |
| match-service | 8082 |
| identity-service | 8083 |
| team-service | 8084 |
| payment-service | 8085 |
| notification-service | 8086 |
| Mailpit (e-mails reçus en local, docker-compose) | 8025 |
| plateforme joueur `apps/teamslot` (Vite) | 5174 |
| plateforme gérant `apps/gerant` (Vite) | 5175 |
| plateforme joueur `apps/teamslot` (nginx dans docker-compose) | 3000 |
| Garage, stockage S3 (docker-compose) | 3900 |

`service-template` écoute aussi sur 8081 mais ne tourne qu'en conteneur (modèle et démo). Dans Docker et Kubernetes, chaque conteneur a son propre réseau : les doublons ne comptent que pour les lancements depuis l'IDE.

### Noms

| Élément | Règle | Exemple |
|---|---|---|
| Dossier et artifactId | `<nom>-service` | `services/venue-service` |
| Paquet Java | `ma.teamslot.<nom>` | `ma.teamslot.venue` |
| `spring.application.name` | `<nom>-service` | `venue-service` |
| Image | `ghcr.io/teamslot-app/<dossier>` | `ghcr.io/teamslot-app/venue-service` |
| Base PostgreSQL | `<nom>`, une base par service | `venue` |

Paquets d'un service : `domain`, `application`, `adapter.in.web`, `adapter.out.persistence`, `events` (outbox, fourni par le modèle). Autres paquets selon le besoin (`config`, `security`).

### Migrations Flyway

- `V1` : schéma initial du service (remplace le baseline vide du modèle).
- `V2` : outbox, fournie par le modèle, à ne pas modifier.
- `V3` et suivants : évolutions.
- Une migration déjà fusionnée ne se modifie jamais.

### Profils et variables d'environnement

Profils : `local` (IDE), `demo` (docker-compose), `staging` (Kubernetes), `test` (tests).

| Variable | Rôle |
|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | connexion PostgreSQL |
| `KAFKA_BOOTSTRAP_SERVERS` | adresse du broker Kafka |
| `JWT_JWK_SET_URI` | clé publique des jetons, publiée par identity (défaut `http://localhost:8083/.well-known/jwks.json`) |
| `JWT_ISSUER` | émetteur attendu (`teamslot-identity`) |
| `IDENTITY_URL`, `VENUE_URL`, `MATCH_URL`, `PAYMENT_URL` | cibles des routes de la passerelle |

Jamais de secret dans le dépôt.

### Tests

Les tests d'intégration tournent sur un vrai PostgreSQL avec Testcontainers : Docker Desktop doit être lancé pour `./mvnw verify`. H2 n'est plus utilisé.

Build Maven unique (ADR-015) : depuis la racine, `./mvnw -B -pl services/<service> -am verify` construit et teste un service et les modules `libs/*` dont il dépend. Services déjà passés au build unique : `service-template`. Les autres se construisent encore depuis leur dossier (`./mvnw verify`).

### Kafka

Topics : `domaine.événement` (ex. `slot.reserved`), clé = identifiant de l'agrégat, topic `.dlt` pour les erreurs. Liste complète dans `docs/events.md`. Montants : entiers en centimes (30000 = 300,00).

### Erreurs

Toutes les erreurs HTTP suivent Problem Details (RFC 9457), type `application/problem+json`, avec le champ `correlationId` en plus. Statuts utilisés : 400, 401, 403, 404, 409.

```json
{
  "type": "about:blank",
  "title": "Forbidden",
  "status": 403,
  "detail": "Seul l'organisateur peut lancer la répartition.",
  "instance": "/api/v1/matches/42/split",
  "correlationId": "7f3c1e0a-5b0e-4a77-9c42-1f6c2d9b8e10"
}
```

### Logs et identifiant de corrélation

Une ligne JSON par événement, sur la sortie standard :

```json
{"timestamp":"2026-10-05T09:12:41.532Z","level":"INFO","service":"match-service","correlationId":"7f3c1e0a-5b0e-4a77-9c42-1f6c2d9b8e10","userId":"42","message":"Match créé"}
```

`userId` n'apparaît que si l'utilisateur est connu. Ne jamais journaliser un jeton, un mot de passe ou un secret.

La passerelle crée `X-Correlation-Id` (UUID) s'il est absent, le transmet aux services et le renvoie dans la réponse. Chaque service le place dans le contexte de log et le copie dans les en-têtes des messages Kafka qu'il produit.

Le service modèle implémentera le format d'erreur et les logs JSON (SCRUM-25) ; les services créés à partir du modèle en hériteront.

## Déploiement continu

```
PR relue + CI verte → main → image (Trivy, signature, SBOM) → GHCR
   → commit du bot dans deploy/k8s/overlays/staging → Argo CD → test de fumée
   → statut « deploy/staging » sur le commit GitHub
```

Détails, voir un déploiement et revenir en arrière : `docs/cd.md`.

## Documentation
- `docs/cd.md` — déploiement continu (pipeline, statut GitHub, retour arrière)
- `docs/adr/` — décisions d'architecture
- `docs/api/` — contrats OpenAPI
- `docs/events.md` — catalogue des événements Kafka
- `docs/security/threat-model.md` — modèle de menaces
- `docs/cluster.md` — cluster local k3d (secours du staging)
- `docs/azure.md` — runbook Azure : accès, démarrer et arrêter le cluster, crédits, secours
- `docs/verification.md` — matrice de vérification (user stories et preuves)
- `docs/zap.md` — scan OWASP ZAP du staging
- `docs/security-howto.md` — règles de sécurité de l'équipe
