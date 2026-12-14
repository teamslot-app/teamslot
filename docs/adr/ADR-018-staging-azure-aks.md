# ADR-018 — Staging sur Azure (AKS) avec les crédits Azure for Students

Statut : proposé (Sprint 4, SCRUM-155)
Remplace : ADR-005, pour l'hébergement du staging seulement (ADR-012 et DynamoDB pour la recherche ne sont pas concernés)

## Contexte
Le staging tourne sur un cluster k3d hébergé par le PC d'une étudiante (ADR-003) : quand le PC est éteint ou redémarre, personne ne peut vérifier un ticket. Le budget du projet est nul. L'abonnement Azure for Students d'Aya offre 100 $ de crédits pendant 12 mois, sans carte bancaire ; une fois épuisé, l'abonnement est désactivé. La soutenance approche (gel du code le 11/12/2026).

## Décision
Le staging cloud est hébergé sur **Azure** et non sur AWS (ADR-005). Cela ne concerne que l'hébergement : ADR-012 (recherche avec DynamoDB) n'est pas modifié.

| Sujet | Choix |
|---|---|
| Cluster | AKS niveau Free, un seul nœud de 2 vCPU / 8 Go (`aks-teamslot-staging`, groupe `rg-teamslot-staging` en `spaincentral`, cluster en région `denmarkeast`) |
| Infrastructure | Terraform dans `infra/azure`, appliqué par la CI avec OIDC (aucun secret Azure dans GitHub) ; `apply` soumis à l'approbation de l'environnement `azure-staging` |
| Secrets | Sealed Secrets conservé (la clé de scellement sauvegardée doit être restaurée avant d'installer le contrôleur) |
| Stockage de fichiers | Garage (compatible S3) dans le cluster, à la place de MinIO |
| Images | GHCR, signées avec cosign |
| Coût | arrêt du cluster la nuit |

### Périmètre réellement atteint au gel du code
- Le pipeline Terraform (SCRUM-43) est en place : plan sur PR, apply sur `main` après approbation. Au 11/12, il ne lit que le groupe de ressources et enregistre sa sortie dans l'état : **aucune ressource AKS n'est encore créée** (SCRUM-151 et SCRUM-45 non réalisés).
- Décision du PO du 10/12 : **k3d reste le staging officiel de la démo**. AKS est une cible documentée, qu'on ne bascule que si le smoke-test, l'E2E et ZAP y passent sans raccourci de sécurité.

### Stockage de fichiers : Garage au lieu de MinIO
Le guide du sprint prévoyait MinIO. Le dépôt GitHub de MinIO est archivé depuis le 25/04/2026 (https://github.com/minio/minio) et il n'y a plus d'images Docker officielles depuis octobre 2025 ; l'équipe l'a constaté le 04/12 (pull refusé). Garage parle la même API S3 : le code de venue-service ne change pas. Image : `dxflrs/garage:v2.6.0` épinglée par empreinte.
- Seul venue-service entre sur le port S3 (NetworkPolicy) ; aucun Ingress ; accès anonyme refusé.
- La patente n'est jamais servie publiquement : lien présigné de courte durée, réservé à son auteur et à un administrateur.

### Chiffrement au repos
Garage ne chiffre pas lui-même les objets (cela demanderait un composant supplémentaire, trop lourd pour ce sprint). Le chiffrement au repos repose sur le disque : sur AKS, les disques Azure sont chiffrés par la plateforme (clés gérées par Azure). **Sur k3d, le disque du PC n'est pas chiffré par le projet** : limite assumée.

### Exception de sécurité AZU-0041 : API Kubernetes sans liste d'IP autorisées
Trivy signale (CRITICAL) que l'API du cluster n'est pas limitée à des adresses IP. Exception validée par le PO (Laila), avec ces conditions :
- **Justification** : l'API est joignable depuis Internet mais protégée par Entra ID avec MFA, Azure RBAC, et sans compte local (`local_account_disabled`). Une liste d'IP mettrait des adresses personnelles dans un dépôt public, et elles changent avec les réseaux de l'équipe.
- **Expiration** : l'exception expire le 2027-01-31 (`#trivy:ignore:AZU-0041:exp:` dans `infra/azure/aks.tf`) ; à revoir si le cluster vit au-delà de la soutenance.
- **Risque résiduel** (à reporter dans la matrice) : une faille d'Entra ID ou un compte compromis donnerait accès à l'API. Les rôles Kubernetes sont limités à ce cluster et retirés à la fin du projet.

### Région du cluster
Le groupe de ressources `rg-teamslot-staging` est en `spaincentral`, mais aucune taille de machine n'y est autorisée pour l'abonnement (`NotAvailableForSubscription`). Le cluster est donc créé en `denmarkeast` (`Standard_D2as_v5` autorisée) ; un cluster peut être dans une autre région que son groupe.

## Conséquences
+ Une fois AKS créé, le staging n'est plus lié à l'allumage d'un PC.
+ L'infrastructure est décrite en code, relue en PR, et la CI n'a aucun secret Azure (OIDC).
+ Les manifestes `deploy/k8s`, Argo CD, les NetworkPolicies et Pod Security ne changent pas.
- Les crédits sont personnels (ceux d'Aya) : s'ils sont épuisés, l'abonnement est désactivé.
- Un seul nœud : pas de haute disponibilité.
- AKS n'a pas été testé de bout en bout : le cluster k3d reste en service.
- L'accès à l'API Kubernetes d'AKS sans liste d'adresses autorisées reste protégé seulement par Entra ID et MFA ; le choix est à confirmer à la création du cluster.

## Alternatives écartées
- **AWS EC2 + k3s (ADR-005)** : crédits de 6 mois seulement, pas de Kubernetes géré gratuit.
- **EKS** : plan de contrôle payant.
- **Azure Blob** : pas d'API S3, un second adaptateur à écrire.
- **Azure Key Vault** : migration de tous les secrets en 8 jours, trop risquée.
- **Rester sur k3d seul** : garde la dépendance au PC d'une étudiante.

## Mise à jour du 14/12

Cette section remplace l'état décrit dans le périmètre au gel du code : le cluster AKS existe (2 nœuds `Standard_B2s_v2`, série burstable, 4 disques au plus par nœud) et le staging y est déployé, accessible via l'opérateur Tailscale au lieu de Traefik. Les mises à jour automatiques sont retirées. k3d reste le staging officiel jusqu'à la validation de la bascule.
