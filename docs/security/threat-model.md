# Modèle de menaces — TeamSlot

| | |
|---|---|
| **Ticket** | SCRUM-13 (création), SCRUM-156 (partie Azure) |
| **Version** | 1.1 — Sprint 4 : ajout de l'abonnement Azure (sections 1, 2, 3, 4.2 et 6) |
| **Méthode** | STRIDE sur le schéma des flux et des frontières de confiance |
| **Source** | Conception TeamSlot v1.1, section 12 (et sections 6.2 et 10) |
| **Relecture** | Aya, puis Sara (référente de la CI de sécurité) |

Ce document répond à trois questions : **que protège-t-on ?** **Contre qui et comment ?** **Quel contrôle, et quel test, l'empêche ?**
Il est vivant : toute nouvelle fonctionnalité qui franchit une frontière de confiance ajoute ou met à jour une ligne.

---

## 1. Ce que l'on protège

| Actif | Pourquoi c'est sensible | Où il vit |
|---|---|---|
| Comptes et jetons (JWT, refresh) | Usurper un joueur ou un gérant | identity-service |
| Réservations et matchs | Bloquer ou voler un créneau ; lire le match d'un autre | venue-service, match-service |
| Paiements et encaissements | Fraude, double débit, faux encaissement sur place | payment-service |
| Données personnelles | Téléphone des joueurs ; un invité n'est qu'un surnom (minimisation) | identity-service, match-service |
| Secrets (clés, jetons CI, identifiants AWS) | Accès à la chaîne de livraison et au cloud | GitHub, cluster (secrets scellés) |
| Chaîne logicielle | Code, dépendances et images déployés dans le cluster | GitHub, GHCR, Argo CD |
| Abonnement Azure et ses crédits | 100 $ personnels à Aya ; **crédits épuisés = abonnement désactivé**, donc plus de staging | Azure (abonnement Azure for Students) |
| Identités Entra ID | Comptes des membres (invitées) et 3 identités managées utilisées par GitHub (`id-github-plan`, `id-github-apply`, `id-github-marche-arret`) : qui les vole agit dans Azure | Annuaire de l'abonnement, `rg-teamslot-staging` |
| État Terraform | Décrit toute l'infrastructure ; le modifier change ce que le prochain `apply` crée ou détruit | Compte de stockage `stteamslottfstate4821`, conteneur `tfstate` |
| Cluster AKS et son nœud | API Kubernetes accessible depuis Internet ; le nœud consomme les crédits | `aks-teamslot-staging` (denmarkeast), groupe `MC_…` |
| VM du SIEM | Reçoit les journaux de sécurité ; consomme les crédits | `rg-teamslot-siem` |

## 2. Qui peut attaquer

| Acteur | Niveau de confiance |
|---|---|
| Internet (toute personne non authentifiée) | Aucune |
| Joueur / organisateur / capitaine authentifié | Limitée : ne voit et ne modifie que ce qui le concerne |
| Gérant de terrain | Limitée : agit seulement sur **son** terrain |
| Administrateur | Élevée, mais tracée |
| Invité sans compte | Aucun accès : n'interagit pas avec le système |
| Dépendance ou image externe | Non fiable tant qu'elle n'est pas analysée |
| Membre de l'équipe dans Azure | Limitée : rôle sur un groupe de ressources seulement, jamais sur l'abonnement ni l'annuaire (sauf Aya, propriétaire) |
| Workflow GitHub Actions d'une PR | Limitée : son code vient d'une branche non relue ; il ne reçoit que l'identité de lecture (`id-github-plan`) |
| Workflow GitHub Actions sur `main` | Élevée dans le groupe, mais seulement après relecture de la PR **et** approbation dans l'environnement `azure-staging` |

## 3. Schéma des flux et frontières de confiance

```mermaid
flowchart LR
  subgraph NET["Internet (non fiable)"]
    U["Joueur / Gérant / Admin<br/>navigateur"]
  end
  subgraph CLUSTER["Cluster k3s"]
    GW["API Gateway<br/>JWT, limitation de débit"]
    SVC["Microservices<br/>contrôle d'accès, recalcul des montants"]
    DATA[("PostgreSQL / Kafka / DynamoDB")]
  end
  subgraph EXT["Services externes"]
    AWS["AWS : SNS/SQS, Lambda"]
    MSG["E-mail : relais SMTP (SCRUM-134)"]
  end
  subgraph SC["Chaîne logicielle"]
    GH["GitHub + GHCR<br/>code, images, manifestes"]
  end
  U -- "HTTPS (TB1)" --> GW
  GW --> SVC
  SVC -- "(TB2)" --> DATA
  SVC -- "(TB3)" --> AWS
  SVC -- "(TB3)" --> MSG
  GH -- "images et manifestes (TB4)" --> SVC
```

| Frontière | Ce qu'elle sépare | Hypothèse de sécurité |
|---|---|---|
| **TB1** | Internet et le cluster | Tout ce qui vient d'un navigateur est non fiable |
| **TB2** | Les services et les données | Chaque service n'accède qu'à **sa propre base** ; aucune base partagée |
| **TB3** | Le cluster et les services externes (AWS, relais e-mail) | Identifiants limités aux services utilisés, stockés en secret scellé |
| **TB4** | La chaîne logicielle et le cluster | Seuls le code relu et les images analysées et signées arrivent en production |
| **TB5** | GitHub Actions et Azure | Aucun secret : jeton OIDC de courte durée, accepté seulement si son **sujet** correspond exactement à celui enregistré sur l'identité (dépôt, et PR ou environnement) |
| **TB6** | Internet et l'API Kubernetes d'AKS | Authentification Entra ID (MFA) obligatoire, compte local désactivé, droits par Azure RBAC |
| **TB7** | Les membres et l'abonnement | Chaque membre n'agit que dans son groupe de ressources ; les droits sont donnés par la propriétaire seule |

## 4. Menaces et contre-mesures (STRIDE)

| STRIDE | Menace dans TeamSlot | Contre-mesure | Test prévu |
|---|---|---|---|
| **S**poofing (usurpation) | Vol ou falsification d'un JWT ; se faire passer pour le gérant afin de confirmer un paiement | JWT signé, expiration courte, refresh révocable, OTP (recommandé) ; rôle de gérant vérifié sur le terrain concerné | S3, S14 |
| **T**ampering (altération) | Modifier le prix ou l'équipement envoyé ; publier un faux événement ; image modifiée | Montants recalculés côté serveur ; Kafka interne au cluster (ACL en backlog) ; images signées (Cosign), `main` protégée | S5 |
| **R**epudiation (déni) | Un capitaine nie avoir retiré un membre ; un gérant nie un encaissement | Journal d'audit des actions sensibles ; logs horodatés avec identifiant de corrélation | Revue du journal |
| **I**nformation disclosure (fuite) | Lire le match ou l'équipe d'un autre (IDOR) ; données d'invités ; secrets ; endpoints Actuator exposés | Contrôle de propriété à chaque requête ; invité = simple surnom ; Gitleaks, secrets scellés ; Actuator interne | S1, S8, S10 |
| **D**enial of service | Rafale de réservations, d'invitations ou de votes ; force brute sur le login | Limitation de débit à la passerelle (429), verrouillage temporaire du compte, autoscaling des services sollicités | S4, test k6 |
| **E**levation of privilege | Un membre se déclare capitaine ; un joueur accède à l'administration ; conteneur root | Rôles vérifiés côté serveur, DTO dédiés (pas d'affectation de masse), pods non-root et Pod Security | S2, S12, Checkov |
| Chaîne logicielle (TB4) | Dépendance vulnérable ou compromise ; image de base vulnérable | Trivy, Dependency-Check, Dependabot, SBOM (Syft), signature des images, quality gates bloquants | Pipeline |

### 4.1 Menaces complémentaires propres à TeamSlot (à valider en relecture)

Déduites des règles métier (conception 6.2) et de la matrice des droits (conception 10.1).

| Menace | STRIDE | Contre-mesure prévue par la conception | Test |
|---|---|---|---|
| Un joueur, ou le gérant d'un autre terrain, confirme un encaissement sur place | S, E | « Seul le gérant du terrain confirme » ; rôle vérifié sur le terrain concerné | S14 |
| Un joueur rejoint un match complet en appelant l'endpoint directement | T | Règles d'état vérifiées côté serveur (409) | S9 |
| Deux réservations simultanées du même créneau | T | Contrainte d'exclusion en base : une seule réservation gagne | Test d'intégration |
| Rejeu d'un paiement ou d'un événement Kafka | T | Clés d'idempotence, unicité en base, événements traités enregistrés | S6 |
| Un participant vote deux fois, pour soi, ou sans avoir joué | T | `UNIQUE (match_id, voter_id)`, `CHECK (voter_id <> candidate_id)`, vote réservé aux participants avec compte | S13 |
| Un membre simple invite, retire un membre ou se déclare capitaine | E | Rôles d'équipe vérifiés côté serveur : seul le capitaine ou le vice-capitaine agit | S12 |
| Un joueur modifie son propre rôle via `PATCH /users/me` | E | DTO dédiés : les champs sensibles ne sont jamais liés à la requête | Test automatisé |
| Un invité sans compte vote ou se connecte | S | Un invité n'est qu'un surnom : aucune authentification, aucun vote | Test automatisé |
| Accès au staging depuis le réseau local du PC d'Amira : port 8080 (Ingress `/api`), API Kubernetes (`--api-port 0.0.0.0:6550`) et port-forwards en `--address 0.0.0.0` | S, I, E | Accès prévu par Tailscale seulement ; à faire : lier ces ports à l'adresse Tailscale. Passerelle : JWT vérifié, routes internes refusées | Scan ZAP baseline (SCRUM-72) ; pendant un scan, le port 8080 est interrogé depuis Internet par le runner (via Tailscale, `tag:ci` limité à ce port) : PC d'Amira jamais sur un Wi-Fi public pendant les scans |

### 4.2 Abonnement Azure (SCRUM-156, Sprint 4)

```mermaid
flowchart LR
  subgraph GH["GitHub"]
    PR["Workflow d'une PR"]
    MAIN["Workflow sur main<br/>environnement protégé"]
  end
  subgraph AZ["Abonnement Azure"]
    ID["Identités managées<br/>plan / apply / marche-arret"]
    TF[("État Terraform")]
    AKS["Cluster AKS"]
    VM["VM du SIEM"]
  end
  M["Membres<br/>(MFA)"]
  PR -- "OIDC, lecture (TB5)" --> ID
  MAIN -- "OIDC, écriture (TB5)" --> ID
  ID --> TF
  ID --> AKS
  ID --> VM
  M -- "rôle sur un groupe (TB7)" --> AKS
  NET["Internet"] -- "API Kubernetes (TB6)" --> AKS
```

| Menace | STRIDE | Parade en place | Ticket | Preuve ou état |
|---|---|---|---|---|
| Vol du compte Azure d'une membre (hameçonnage, mot de passe réutilisé) | S, E | MFA obligatoire (paramètres de sécurité par défaut) ; rôle limité à un groupe de ressources ; aucun rôle d'annuaire ni Propriétaire donné ; accès invité au plus restrictif | SCRUM-41 | Capture IAM, refus `AuthorizationFailed` de Laila (SCRUM-41) |
| Secret Azure volé dans GitHub (dépôt, journaux, fork) | I, E | **Aucun secret Azure** dans GitHub : connexion par OIDC, jeton valable quelques minutes ; seuls des identifiants publics (tenant, abonnement, client) en variables ; Gitleaks sur chaque PR | SCRUM-43 | Liste des secrets du dépôt : aucun `AZURE_*` ni `ARM_*` |
| Identifiant fédéré trop large : n'importe quelle branche, ou un autre dépôt, obtient l'identité d'écriture | S, E | Sujets exacts, sans joker ; `apply` seulement depuis l'environnement `azure-staging` (branche `main`, 2 relectrices, pas d'auto-approbation, pas de contournement par les administrateurs) ; le sujet contient les **identifiants immuables** de l'organisation et du dépôt (`teamslot-app@333815736/teamslot@1387646603`) : un dépôt recréé ou renommé avec le même nom n'est pas accepté | SCRUM-43 | Run #4 de `infra` refusé : « Branch … is not allowed to deploy to azure-staging » |
| Une PR malveillante exécute son code avec l'identité du `plan` | I, T | `id-github-plan` est **en lecture seule** (Lecteur, Storage Blob Data Reader) et ne verrouille pas l'état (`-lock=false`) ; les PR venant d'un fork ne reçoivent pas de jeton OIDC ; le workflow n'a que les permissions qu'il déclare (`permissions: {}` par défaut) | SCRUM-43 | Risque résiduel en section 6 (lecture de l'état et des identifiants utilisateur du cluster) |
| Altération ou vol de l'état Terraform | T, I | Compte de stockage durci : authentification Entra ID seulement (clé partagée désactivée), TLS 1.2, HTTPS seul, aucun accès anonyme ; versions et suppression réversible 7 jours ; seule `id-github-apply` écrit ; rôle temporaire d'initialisation retiré | SCRUM-43 | Retrait du rôle vérifié par un refus de permission (12/12) |
| Une PR introduit une erreur de configuration (stockage public, port ouvert, VM avec IP publique) | T, I | Relecture de la PR et du plan affiché en commentaire ; Trivy (configuration) déjà dans la CI ; checkov bloquant par `ci-gate` | SCRUM-152 | Trivy et checkov en place (#353) ; blocage prouvé par une PR de test (#355) |
| Épuisement des crédits = déni de service (abonnement désactivé) | D | Budget de 70 $ sur l'abonnement, alertes à 25, 50 et 80 % et prévision à 100 %, envoyées à Aya et Sara ; arrêt de nuit du cluster et de la VM (`marche-arret`) ; aucune ressource créée à la main ; quota de vCPU de l'abonnement | SCRUM-40, SCRUM-152 | Budget vérifié (`az consumption budget show`) ; alertes en retard de 8 à 24 h (section 6) |
| Création de ressources coûteuses (minage) avec une identité volée | E, D | `id-github-apply` Contributeur sur deux groupes seulement, utilisable après approbation humaine ; membres limitées à leur groupe ; régions imposées par la politique Azure for Students ; budget et prévision | SCRUM-40, SCRUM-43 | — |
| API Kubernetes d'AKS exposée sur Internet | S, E | Compte local désactivé ; Entra ID avec MFA ; Azure RBAC ; aucun kubeconfig dans les sorties Terraform | SCRUM-151 | Exception AZU-0041 justifiée dans `aks.tf` et ADR-018 (section 6) |
| Abus de l'identité `marche-arret` (environnement sans approbation) | D | Rôle personnalisé minimal : lire, démarrer, arrêter, désallouer ; **ni** création, **ni** modification, **ni** suppression, **ni** accès à Kubernetes ; environnement limité à `main` | SCRUM-152 | Le pire cas est l'arrêt du staging (section 6) |
| Une action dans Azure niée ou non vue (suppression, nouveau rôle) | R | Journal d'activité de l'abonnement (90 jours) consultable ; chaque apply lié à un commit et à une approbation dans GitHub | SCRUM-40 | Consultation par l'équipe **à vérifier** |
| VM du SIEM attaquée depuis Internet | S, E | Aucune IP publique ; NSG qui refuse toute connexion entrante ; arrêt chaque nuit | SCRUM-159 | Plan de la PR #329 |
| Derrière le load balancer d'AKS, toutes les requêtes semblent venir de la même adresse : la limite de connexion bloque tout le monde | D | Lire `X-Forwarded-For` posé par le proxy de confiance seulement | SCRUM-149 | **À faire** (même défaut que sur k3d) |

## 5. Plan de tests de sécurité (S1 à S14)

| ID | Scénario | Résultat attendu |
|---|---|---|
| S1 | Un joueur lit ou modifie le match d'un autre en changeant l'identifiant (IDOR) | 403 ou 404, aucune donnée exposée |
| S2 | Un joueur appelle un endpoint d'administration | 403 |
| S3 | JWT expiré, signature modifiée ou algorithme « none » | 401 |
| S4 | Force brute sur le login (centaines de tentatives) | Verrouillage ou 429 ; alerte visible dans Grafana |
| S5 | Le client envoie un prix de créneau ou d'équipement modifié | Le serveur ignore la valeur et recalcule |
| S6 | Rejeu de la même requête de paiement ou du même événement | Un seul paiement enregistré par match |
| S7 | Upload d'un faux fichier (logo d'équipe) ou d'un fichier trop gros | Refus avec une erreur claire |
| S8 | Injection SQL dans les paramètres de recherche de terrains | Aucune erreur SQL, aucun résultat détourné |
| S9 | Rejoindre un match déjà complet en appelant l'endpoint directement | 409, place refusée |
| S10 | Accès public à `/actuator/env` ou `/actuator/heapdump` | Non exposé (404 ou 401) |
| S11 | Position GPS falsifiée pour un check-in (recommandé) | Check-in refusé si l'écart est trop grand |
| S12 | Un membre simple invite un joueur, retire un membre ou se déclare capitaine | 403 ; seul le capitaine ou le vice-capitaine peut le faire |
| S13 | Vote du MVP : voter deux fois, voter pour soi, voter sans avoir joué le match | Les trois votes sont refusés |
| S14 | Un joueur (non gérant) marque un paiement sur place comme encaissé | 403 ; seul le gérant du terrain concerné le peut |

Ces tests sont définis dans le plan de tests de sécurité du dossier de projet (section 11.6). Chacun devient un test automatisé dans la CI, sauf S4 (script sur staging) et S11 (test manuel, recommandé).

## 6. Risques acceptés et points en backlog

| Point | Décision | Échéance |
|---|---|---|
| ACL et TLS Kafka (authentifier les producteurs d'événements) | Kafka reste interne au cluster pour l'instant ; ACL en backlog | Après le Sprint 1 |
| OTP à l'inscription | Recommandé, non obligatoire au démarrage | À trancher en Sprint Planning |
| Paiement en ligne | Simulé : aucune donnée de carte n'est traitée ni stockée | Jusqu'à l'ajout d'un vrai fournisseur (ADR à écrire) |
| Un seul broker Kafka et un seul cluster local | Acceptable pour un projet pédagogique ; disponibilité limitée | — |
| API Kubernetes d'AKS accessible depuis Internet, sans liste d'adresses IP (AZU-0041) | Une liste exposerait des adresses personnelles dans un dépôt public et changerait avec les réseaux ; l'API reste protégée par Entra ID, MFA et Azure RBAC (ADR-018) | Exception à revoir avant le 31/01/2027 |
| Compte de stockage de l'état accessible depuis Internet (réseau public) | Les runners GitHub n'ont pas d'adresse fixe ; l'accès exige une identité Entra ID et un rôle sur le conteneur | Tant que le pipeline tourne sur des runners hébergés par GitHub |
| L'identité du `plan` lit l'état Terraform et les identifiants utilisateur du cluster | Nécessaire pour calculer un plan. Le cluster n'utilise que l'authentification Entra ID et Azure RBAC, sans rôle Kubernetes pour cette identité ; l'état ne contient aucun mot de passe | À revoir si une ressource avec secret entre dans Terraform |
| `marche-arret` ne vérifie l'étiquette `arret-nuit` que dans le workflow, pas dans le rôle | Azure ne permet pas de limiter ces actions par étiquette ; le pire cas est l'arrêt d'une VM ou du cluster du staging, sans perte de données | Accepté pour le projet |
| Workflows planifiés de GitHub retardés ou sautés | Plusieurs horaires par nuit et un garde-fou contre les arrêts en journée (PR #331) ; arrêt manuel possible | Constat du 15/12 : retards de 16 à 21 h, aucun arrêt automatique effectif ; coût ~0,45 $/jour, risque accepté jusqu'à SCRUM-160 (planification dans Azure) |
| Alertes de budget en retard de 8 à 24 h | Elles complètent l'arrêt de nuit, elles ne le remplacent pas ; marge de 30 $ entre le budget et les crédits | — |
| Rôle Cost Management Contributor de Sara sur l'abonnement | Nécessaire pour gérer le budget ; n'agit sur aucune ressource | **À retirer à la fin du projet** (Aya) |
| Scan ZAP sans authentification | Baseline passif sur les routes publiques et les réponses 401 (SCRUM-72) ; scan authentifié avec un compte de test dédié au staging, en backlog | Sprint 3 |

## 7. Comment ce modèle reste vivant

1. **Nouvelle fonctionnalité** qui franchit une frontière (nouvel appel externe, nouveau rôle, nouvel endpoint sensible) : on ajoute la menace et son test dans ce fichier, dans la même pull request.
2. **Chaque contre-mesure** devient un test automatisé dans la CI dès qu'elle est implémentée (Gitleaks, SonarCloud, Trivy, tests d'autorisation, OWASP ZAP).
3. **Chaque règle de la matrice des droits** (conception 10.1) est un test.
4. **Revue** à la fin de chaque sprint : une menace nouvelle, une menace traitée, une menace acceptée.


### SCRUM-160 — arrêt Azure Automation (préparation)

L'identité managée du compte Automation doit recevoir le rôle TeamSlot marche-arret staging sur les deux seules ressources nommées. Les actions sont limitées à la lecture ARM et aux transitions de puissance, sans accès Kubernetes, extension VM ni secret. Le garde-fou UTC et le report de soirée limitent les arrêts involontaires. La validation et l'activation après soutenance sont décrites dans la [procédure de bascule](../../infra/azure/automation/README.md).
