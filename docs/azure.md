# Runbook Azure du staging (SCRUM-157)

Ce document est la **procédure à suivre** pour utiliser le staging TeamSlot : obtenir l'accès à Azure, démarrer et
arrêter le cluster, surveiller les crédits, utiliser le cluster k3d, et savoir qui contacter.
Critère d'acceptation de SCRUM-157 : **une autre membre de l'équipe le suit sans aide et y arrive.**

> **État au 15/12** : **le staging officiel de la démo est AKS** (`aks-teamslot-staging`), validé par Amira
> (SCRUM-45 : Argo CD, smoke-test, E2E et ZAP), décision de Laila (PO) du 15/12. Le cluster **k3d d'Amira reste le
> secours** : section 5 pour l'adresse, la bascule et le retour.
>
> L'arrêt de nuit est planifié dans Azure depuis SCRUM-160 (section 3.1) : AKS s'arrête à 23 h 17 et redémarre à 8 h 13 (UTC).
> Le budget et les alertes de crédits sont en place depuis le 12/12 (section 4).

## 1. Ce qui existe

| Élément | Valeur | Qui le gère |
|---|---|---|
| Abonnement | Azure for Students : 100 $ de crédits valables 12 mois, sans carte bancaire. **Crédits épuisés = abonnement désactivé.** | Aya (Propriétaire) |
| Annuaire (Entra ID) | Annuaire personnel de l'abonnement (« Répertoire par défaut »). Son domaine n'est **pas** écrit dans le dépôt, qui est public : il est donné dans le groupe privé de l'équipe. | Aya |
| Groupe de ressources | `rg-teamslot-staging`, région `spaincentral`, étiquettes `projet=teamslot`, `env=staging` | Aya (création), Amira et Sara (contenu) |
| Groupe du SIEM | `rg-teamslot-siem`, région `denmarkeast` (la taille `Standard_B2s` y est disponible), étiquettes `projet=teamslot`, `env=siem`. Créé le 12/12 pour la VM du SIEM (SCRUM-159) | Aya (création), Laila (contenu, par Terraform) |
| Régions autorisées | Imposées par la politique d'Azure for Students : `germanywestcentral`, `denmarkeast`, `spaincentral`, `polandcentral`, `italynorth`. **`francecentral` est refusée** (`RequestDisallowedByPolicy`). | (Azure) |
| Fournisseurs de ressources enregistrés | `Microsoft.Network`, `Microsoft.ContainerService`, `Microsoft.Compute`, `Microsoft.Storage`, `Microsoft.ManagedIdentity` (9/12, par l'équipe) ; `Microsoft.Insights` (16/12, export de l'audit AKS, SCRUM-159). `Microsoft.Security` (Defender for Cloud) : sans action de l'équipe. Le 16/12 à 15 h 05, le service Defender (« Windows Azure Security Resource Provider ») a lui-même assigné l'initiative « ASC Default » et enregistré `Microsoft.PolicyInsights` et la fonctionnalité `Microsoft.GuestConfiguration` (vérifié par Aya dans le journal d'activité). Les fournisseurs de base (Authorization, Resources, Billing…) sont enregistrés par défaut par Azure. **Aucun plan Defender payant** (couverture « Non inscrit »). | Aya |
| Cluster AKS | `aks-teamslot-staging` dans `rg-teamslot-staging`, région `denmarkeast` (Terraform, `infra/azure/aks.tf`). Niveau **Free**, **2 nœuds** `Standard_B2s_v2` (2 vCPU, 8 Go, disque de 30 Go) depuis #336 : 4 disques au plus par nœud, 7 demandés par le staging. Compte local désactivé, **Azure RBAC** pour Kubernetes, réseau Azure CNI overlay + **Calico** (NetworkPolicies appliquées), mises à jour automatiques retirées (#340). Accès privé par Tailscale (#346). **Staging officiel de la démo depuis le 15/12** (décision de Laila), k3d en secours (section 5) | Amira |
| Infrastructure as code | Dossier `infra/azure` (Terraform), pipeline `.github/workflows/infra.yml` : détails en section 1.1. Le groupe de ressources est créé hors Terraform : Terraform le **lit** (`data "azurerm_resource_group"`), il ne le crée pas. | Sara |

### Rôles (moindre privilège)

| Qui | Rôle Azure | Portée |
|---|---|---|
| Aya | Propriétaire | Abonnement |
| Amira | Contributeur | `rg-teamslot-staging` seulement |
| Sara | Contributeur | `rg-teamslot-staging` seulement |
| Laila | Lecteur | `rg-teamslot-staging` seulement |
| Sara | Cost Management Contributor | Abonnement : voir les coûts et gérer les budgets, **aucune action sur les ressources** (12/12, SCRUM-40) |
| Amira | Azure Kubernetes Service RBAC Cluster Admin + Azure Kubernetes Service Cluster User Role | Cluster `aks-teamslot-staging` **seulement** (pas le groupe) : administrer Kubernetes et obtenir le kubeconfig (sans mot de passe, par Entra ID) |
| Identité managée de `vm-teamslot-siem` | Storage Blob Data Reader | Conteneur `insights-logs-kube-audit-admin` de `stteamslotaudit5917` **seulement**, attribué à la main par Aya le 16/12 (section 1.2) |

- Aucun rôle d'**annuaire** (comme « Administrateur général ») n'est donné aux invitées.
- Un **Contributeur** crée et supprime des ressources dans le groupe, mais ne peut **ni** donner de droits **ni** agir
  sur l'abonnement (par exemple enregistrer un fournisseur). Ces actions passent par la propriétaire.
- Annuaire durci : paramètres de sécurité par défaut actifs (**MFA obligatoire pour tous**), accès invité au niveau
  le plus restrictif (un invité ne voit que son propre compte), invitations réservées aux administrateurs.
- Preuves : SCRUM-41 (capture IAM, création puis suppression d'un NSG par Amira, refus `AuthorizationFailed` pour Laila).

### 1.1 Terraform et le pipeline OIDC (SCRUM-43)

GitHub Actions se connecte à Azure **sans aucun secret** : à chaque exécution, GitHub fournit un jeton OIDC de courte
durée, et Azure ne l'accepte que s'il correspond exactement au **sujet** enregistré sur l'identité.

| Identité (dans `rg-teamslot-staging`) | Quand | Sujet fédéré accepté | Rôles |
|---|---|---|---|
| `id-github-plan` | Chaque PR qui touche `infra/azure` | `repo:teamslot-app@333815736/teamslot@1387646603:pull_request` | Lecteur sur le groupe ; Storage Blob Data **Reader** sur le conteneur `tfstate` ; **Azure Kubernetes Service Cluster User Role** sur le cluster seulement (13/12, validé par Sara : au rafraîchissement, le fournisseur azurerm lit le kubeconfig du cluster, sinon le plan échoue) |
| `id-github-apply` | Push sur `main`, dans l'environnement `azure-staging` | `repo:teamslot-app@333815736/teamslot@1387646603:environment:azure-staging` | Contributeur sur le groupe ; Storage Blob Data **Contributor** sur le conteneur `tfstate` |
| `id-github-marche-arret` | Arrêt de nuit (SCRUM-152), dans l'environnement `azure-staging-marche-arret` | `repo:teamslot-app@333815736/teamslot@1387646603:environment:azure-staging-marche-arret` | Rôle personnalisé « TeamSlot marche-arret staging » sur `rg-teamslot-staging` et `rg-teamslot-siem` (voir plus bas) |

Sur `rg-teamslot-siem`, `id-github-plan` est aussi **Lecteur** et `id-github-apply` **Contributeur** (12/12) : la VM du
SIEM passe par le même pipeline Terraform.

**Rôle « TeamSlot marche-arret staging »** (personnalisé, 12/12) : il ne permet **que** de lire le groupe, démarrer et
arrêter un cluster AKS, démarrer et **désallouer** une VM, et suivre ces opérations. Ni création, ni modification, ni
suppression, ni accès à Kubernetes. Son environnement GitHub n'accepte que `main`, **sans approbation** : c'est
acceptable parce que le rôle ne peut rien casser.
Limite connue (risque accepté, modèle de menaces) : le rôle ne peut pas vérifier l'étiquette `arret-nuit = oui`, c'est
le workflow qui filtre. Il pourrait donc désallouer **n'importe quelle VM** des deux groupes ; au pire, on la rallume,
sans perte de données.

- **Les sujets utilisent les identifiants numériques** de l'organisation et du dépôt (ce que GitHub envoie) : si le
  dépôt était supprimé puis recréé sous le même nom par quelqu'un d'autre (repo-jacking), ses jetons seraient refusés.
- **Le plan des PR est en lecture seule** (`terraform plan -lock=false`) : une PR, donc du code pas encore relu, ne peut
  ni modifier ni supprimer l'état. Seul l'apply sur `main` prend le verrou.
- **Environnement GitHub `azure-staging`** : branche `main` seulement, approbation obligatoire par Amira ou Sara,
  « Prevent self-review » (la personne qui a fusionné ne peut pas approuver), contournement par les administrateurs
  désactivé. Un apply lancé depuis une autre branche est refusé **avant** toute demande de jeton.
- **Aucun secret Azure dans GitHub** : seules des **variables** (identifiants d'annuaire, d'abonnement et des deux
  identités, qui ne permettent rien sans jeton OIDC valide). Leurs valeurs ne sont pas recopiées ici.
- **État Terraform** : compte `stteamslottfstate4821`, conteneur `tfstate`, fichier `staging.tfstate`
  (`infra/azure/backend.tf`). TLS 1.2, HTTPS seul, accès anonyme désactivé, **clés d'accès désactivées** (connexion
  par Entra ID seulement), versionnage, corbeille 7 jours.
- **Limite connue** : l'approbation de l'environnement a lieu **avant** le plan du job apply. La relectrice s'appuie
  donc sur le plan posté en commentaire de la PR : le lire avant d'approuver.

**Deux exceptions à « tout en Terraform »** (décision de SCRUM-43) :

1. **Le compte de stockage de l'état** est créé à la main (Sara, 10/12) : Terraform a besoin de l'état pour démarrer,
   il ne peut donc pas créer le compte qui le contient.
2. **L'état vide initial** (`staging.tfstate`) a été déposé **une seule fois** par Sara, avec un rôle Storage Blob Data
   Contributor **temporaire** donné par Aya, puis retiré (retrait vérifié : Sara n'a plus accès au conteneur).
   L'identité plan, en lecture seule, ne peut pas créer ce fichier.

Toute autre ressource du groupe passe par une PR dans `infra/azure`.

### 1.2 VM du SIEM (SCRUM-159, Laila)

Le SIEM (ELK) tourne sur une **VM à part**, pas dans le cluster : sur le k3d d'Amira, il ne reste qu'environ 3 Go
(mesure du 12/12), et ELK en demande autant. Un OOMKill du staging pendant la démo est le risque à éviter.

| Élément | Valeur |
|---|---|
| Groupe de ressources | `rg-teamslot-siem`, région `denmarkeast`, créé à la main par Aya (comme `rg-teamslot-staging`) |
| Rôles sur ce groupe | `id-github-plan` : Lecteur ; `id-github-apply` : Contributeur. **Aucun humain n'a de rôle.** |
| Ressources (Terraform, `infra/azure/siem.tf`) | `vnet-teamslot-siem`, `snet-siem`, `nsg-teamslot-siem`, `nic-teamslot-siem`, `vm-teamslot-siem` (Standard_B2s, Ubuntu 24.04, Trusted Launch) |
| Réseau | **Aucune adresse IP publique.** NSG : toute entrée refusée, y compris depuis le réseau virtuel. Sortie vers Internet (paquets, images, coordination Tailscale) seulement. |
| Accès | Par **Tailscale** uniquement (`teamslot-siem`), SSH par Tailscale. Pas de mot de passe. |
| **Arrêt automatique** | Runbook Azure Automation (SCRUM-160, `infra/azure/arret-nuit.tf`) : désallocation chaque soir à 22 h 13 UTC. Pas de démarrage automatique. Pour démarrer la VM à la demande ou la désallouer après usage, contacter Aya (`az vm start -g rg-teamslot-siem -n vm-teamslot-siem` ou `az vm deallocate -g rg-teamslot-siem -n vm-teamslot-siem`). |
| **Date de suppression** | **15 janvier 2027** (`siem_date_suppression` dans `infra/azure/variables.tf`) (étiquette `supprimer-le` sur chaque ressource). À cette date : PR qui retire `siem.tf`, puis Aya supprime `rg-teamslot-siem`. |

**Accès de la VM aux journaux d’audit AKS**

Après l’activation de l’identité managée `SystemAssigned` de `vm-teamslot-siem` et la création du conteneur par
Azure Monitor, Aya attribue manuellement `Storage Blob Data Reader` à cette identité, hors Terraform, sur le seul
conteneur `insights-logs-kube-audit-admin` du compte `stteamslotaudit5917`. AzCopy utilise l’identité de la VM.
L’identifiant de l’identité est lu dans le terminal d’Aya.

En fin de projet, Aya retire cette attribution avant de supprimer la VM et le compte de stockage. Exécuter dans
Azure Cloud Shell (Bash), avec l’abonnement du projet sélectionné.

```bash
(
  set -eu
  principal_id=$(az vm show -g rg-teamslot-siem -n vm-teamslot-siem --query identity.principalId -o tsv)
  account_id=$(az storage account show -g rg-teamslot-staging -n stteamslotaudit5917 --query id -o tsv)
  test -n "$principal_id" && test -n "$account_id" || exit 1
  scope="$account_id/blobServices/default/containers/insights-logs-kube-audit-admin"
  az role assignment delete --assignee-object-id "$principal_id" --role 'Storage Blob Data Reader' --scope "$scope"
)
```

**Enrôlement Tailscale après le déploiement**

1. Laila crée une clé à usage unique, pré-autorisée, avec `tag:siem` et une durée de validité d’une heure. Choisir un
   appareil persistant pour qu’il conserve son identité pendant les arrêts de nuit.
2. Aya utilise le script du dépôt avec Azure Managed Run Command. Exécuter depuis la racine du dépôt, dans Git Bash.
   Lancer le bloc puis saisir la clé à l’invite. Utiliser une session sans traçage shell ni mode debug Azure CLI.

   ```bash
   (
     read -rsp 'Clé Tailscale : ' TS_KEY || exit 1
     printf '\n'
     az vm run-command create -g rg-teamslot-siem --run-command-name joindre-tailscale \
       --vm-name vm-teamslot-siem --location denmarkeast \
       --script "$(<deploy/siem/rejoindre-tailscale.sh)" --timeout-in-seconds 1800 \
       --protected-parameters "TS_AUTHKEY=$TS_KEY" --output none
   )
   ```

3. Aya vérifie la réussite avec `az vm run-command show -g rg-teamslot-siem --vm-name vm-teamslot-siem --run-command-name joindre-tailscale --instance-view --query instanceView.executionState -o tsv` renvoie `Succeeded`
   puis supprime la ressource Run Command avec `az vm run-command delete -g rg-teamslot-siem --vm-name vm-teamslot-siem --run-command-name joindre-tailscale`.
   Laila révoque la clé après la tentative. La clé est transmise hors de Terraform. L’appel CLI la fait transiter brièvement
   dans les arguments du processus local d’Aya.

**Politique Tailscale**

- Autoriser uniquement les administratrices désignées à joindre `tag:siem` sur TCP 22. Ajouter une règle Tailscale SSH
  pour ces mêmes personnes et le compte Linux `siemadmin`.
- Autoriser le collecteur à joindre `tag:siem` sur TCP 9200 et l’équipe sur TCP 5601 pour la démo. Elasticsearch et
  Kibana utilisent leur propre authentification.
- Après l’enrôlement, vérifier l’accès d’administration et la sortie Internet de la VM. La sortie repose sur
  `default_outbound_access_enabled = true` et reste à confirmer dans Azure.

## 2. Obtenir l'accès

### 2.1 Une nouvelle membre (fait par la propriétaire)

1. Portail Azure → **Microsoft Entra ID** → **Utilisateurs** → **+ Nouvel utilisateur** → **Inviter un utilisateur
   externe** (jamais « Créer un utilisateur » : ce serait un compte dont la propriétaire connaît le mot de passe).
   Type d'utilisateur : **Invité**. Onglet **Attributions** : **vide**.
2. La personne accepte l'invitation reçue par e-mail, puis configure Microsoft Authenticator à la première connexion.
3. Rôle sur le **groupe seulement**, dans **PowerShell** (voir le piège de Git Bash, section 6) :

   ```powershell
   $RG = az group show -n rg-teamslot-staging --query id -o tsv
   $ID = az ad user list --filter "userType eq 'Guest' and displayName eq '<Prénom>'" --query "[0].id" -o tsv
   "RG ok : $($RG.EndsWith('/resourceGroups/rg-teamslot-staging'))  personne trouvée : $([bool]$ID)"
   az role assignment create --assignee-object-id $ID --assignee-principal-type User --role "Contributor" --scope $RG -o none
   ```

   Ne lancer la dernière ligne que si la ligne précédente affiche deux `True`. Remplacer `Contributor` par `Reader`
   pour un accès en lecture seule.
4. Vérifier : `az role assignment list --resource-group rg-teamslot-staging --query "[].{qui:principalName, role:roleDefinitionName}" -o table`

### 2.2 Se connecter (chaque membre)

1. Installer **Azure CLI** depuis la source officielle de Microsoft : l'installateur MSI
   `https://aka.ms/installazurecliwindowsx64` (documenté sur learn.microsoft.com). Avant de l'ouvrir, vérifier la
   signature :

   ```powershell
   Get-AuthenticodeSignature "$env:USERPROFILE\Downloads\azure-cli-*-x64.msi" | Format-List Status, SignerCertificate
   ```

   On attend `Status : Valid` et `O=Microsoft Corporation`. (winget peut proposer une ancienne version, 2.53, dont le
   lien de téléchargement ne marche plus.)
2. Se connecter à **l'annuaire du projet** (et non à son annuaire personnel) :

   ```bash
   az login --tenant <domaine-de-l-annuaire>
   az account show --query "{abonnement:name, etat:state}" -o table
   ```

   On attend `Azure for Students` et `Enabled`. Si un autre abonnement s'affiche, on n'est pas dans le bon annuaire :
   recommencer `az login` avec le bon domaine.

   **Où trouver le domaine de l'annuaire** : il n'est **jamais** écrit dans le dépôt (section 7). Le demander **en
   privé** à Aya (propriétaire), et remplacer tout `<domaine-de-l-annuaire>`, chevrons compris, par la vraie valeur.
3. Vérifier ses **propres droits** (dans PowerShell) :

   ```powershell
   az role assignment list --all --assignee "$(az ad signed-in-user show --query id -o tsv)" --query "[].{role:roleDefinitionName, portee:resourceGroup}" -o table
   ```

   On attend le rôle de la section 1 sur `rg-teamslot-staging` (Contributeur ou Lecteur), et rien d'autre. Un rôle en
   plus, ou un rôle sur un autre groupe : prévenir Aya. Ne pas coller cette sortie dans le groupe ni dans Jira sans la
   relire (elle peut contenir des identifiants).

## 3. Démarrer et arrêter le cluster

Un nœud AKS coûte tant qu'il tourne : **on arrête le cluster quand personne ne s'en sert.** Au niveau Free, le plan de
contrôle est gratuit ; on paie seulement le nœud.

```bash
az aks start -g rg-teamslot-staging -n aks-teamslot-staging    # quelques minutes
az aks show  -g rg-teamslot-staging -n aks-teamslot-staging --query powerState.code -o tsv   # Running / Stopped
az aks stop  -g rg-teamslot-staging -n aks-teamslot-staging
```

### 3.1 Arrêt automatique : planifié dans Azure (SCRUM-160)

Jusqu'au 17/12, l'arrêt de nuit passait par les horaires du workflow `marche-arret` (SCRUM-152). GitHub les lançait
avec **16 à 21 h de retard** (constat du 15/12) ; le garde-fou les ignorait, donc rien ne s'arrêtait la nuit. Les
horaires sont désormais tenus par Azure, décrits en Terraform dans `infra/azure/arret-nuit.tf`. Heures en **UTC**
(= heure du Maroc en décembre).

| Heure (UTC) | Ce qui se passe | Mécanisme |
|---|---|---|
| **22 h 13** | Désallocation de la VM du SIEM | Compte Automation `aa-teamslot-arret-nuit`, runbook `arret-nuit` (`Action = Stop`, `Cible = Siem`) |
| **23 h 17** | Arrêt du cluster AKS | Même runbook (`Action = Stop`, `Cible = Aks`) |
| **8 h 13** | Démarrage du cluster AKS (le SIEM se démarre à la main) | Même runbook (`Action = Start`, `Cible = Aks`) |

Le compte Automation est en **northeurope** (son groupe reste `rg-teamslot-staging`, en denmarkeast) : l'abonnement
étudiant n'autorise ces comptes qu'en eastus, eastus2, westus, northeurope, southeastasia et japanwest. L'arrêt
automatique natif d'Azure (DevTestLab) n'existe pas en denmarkeast : la VM du SIEM est donc désallouée par le même
runbook (constat de l'apply du 17/12, qui n'avait rien créé).

- **Identité** : l'identité managée du compte Automation, sans aucun secret, avec le rôle « TeamSlot marche-arret
  staging » sur `rg-teamslot-staging` **et** `rg-teamslot-siem` (le même que `id-github-marche-arret`, qui permet déjà
  de désallouer une VM). Ni clé de compte ni webhook : seules
  les deux planifications lancent le runbook.
- **Mise en place, une seule fois par Aya (propriétaire)** : les identités Terraform ne peuvent ni enregistrer un
  fournisseur ni donner de droits. Avant le premier apply : `az provider register -n Microsoft.Automation`. Après l'apply : donner le rôle à
  l'identité du compte Automation sur les deux groupes, lue par `az automation account show` (commande en tête de `arret-nuit.tf` ; pas d'output Terraform,
  qui l'afficherait dans le log public de l'apply).
- **Arrêter ou démarrer à la main, sans aucun droit Azure** : GitHub → **Actions → marche-arret → Run workflow** →
  branche `main` → `stop` ou `start`. Toute membre qui a l'accès en écriture au dépôt peut le faire. `stop` arrête le
  cluster **et** les VM `arret-nuit = oui`. Le workflow n'a plus d'horaires.
- **Garder le cluster allumé une nuit (soirée de travail, veille de démo)** : variable Automation
  `GarderAllumeJusqua` = date de la **soirée** concernée (`AAAA-MM-JJ`) :
  `az automation variable update -g rg-teamslot-staging --automation-account-name aa-teamslot-arret-nuit -n GarderAllumeJusqua --value '"2026-12-18"'`
  (il faut le rôle Contributeur sur le groupe : Aya, Amira ou Sara). L'arrêt de cette soirée-là est sauté (« Arrêt
  reporté » dans la sortie du job) ; le soir suivant, l'arrêt reprend tout seul. **La personne qui demande le report
  arrête le cluster elle-même en finissant** (Run workflow → `stop`). Sans ce rôle : laisser l'arrêt se faire, puis
  Run workflow → `start`.
- **Le jour de la démo** : régler `GarderAllumeJusqua` sur la veille si l'équipe répète le soir ; le matin, vérifier
  que le cluster est `Running`, sinon **Run workflow → `start`** au moins 15 min avant (démarrage du cluster, puis
  synchronisation d'Argo CD).
- **Vérifier qu'un arrêt a eu lieu** : portail → `aa-teamslot-arret-nuit` → **Jobs** (sortie « État avant », « Stop
  demandé ») ; journal d'activité du groupe (`Stop Managed Cluster`, `Start Managed Cluster`, `Deallocate Virtual
  Machine`) ; ou `az aks show … --query powerState.code`.
- **Une VM s'arrête avec `az vm deallocate`**, jamais avec `az vm stop` seul : une VM simplement « arrêtée » garde sa
  machine réservée et **reste facturée**. Le runbook désalloue.
- Limite connue : le rôle de `id-github-marche-arret` ne vérifie pas les étiquettes (Azure ne le permet pas) ; le
  filtre est dans le workflow (risque accepté, `docs/security/threat-model.md`, section 6).

- Après un démarrage d'AKS : attendre qu'Argo CD ait synchronisé **avant** de tester. Amira vérifie dans **l'Argo CD
  d'AKS** que `teamslot-staging` est **Synced** et **Healthy**, et que les Jobs du smoke-test et de l'E2E ont réussi.
  Ne **pas** se fier au statut `deploy/staging` des commits : il vient du k3d de secours, pas d'AKS (section 5).
- Un pod qui redémarre juste après le démarrage peut être normal (sondes `startupProbe` des services Java). Vérifier à
  nouveau quelques minutes plus tard avant de conclure à une panne.

## 4. Crédits et alertes

- **Où voir le solde** : portail Azure → chercher **Education** → **Vue d'ensemble** : crédits disponibles, date
  d'expiration, coûts du mois. Le chiffre peut avoir jusqu'à 24 h de retard.
- **Solde au 12/12** : 100 $ sur 100 $ (rien de consommé), crédits valables jusqu'au 30/11/2027.
- **Budget (Sara, SCRUM-40)** : `budget-credits-etudiant`, **sur l'abonnement entier**, annuel, **70 $** (30 $ de marge
  sur les 100 $). Il est sur l'abonnement, pas sur le groupe : AKS range sa VM, son disque et son IP dans un groupe
  séparé (`MC_…`), qu'un budget limité à `rg-teamslot-staging` ne verrait pas.
- **Alertes par e-mail** (Aya et Sara) : dépenses réelles à 25 %, 50 % et 80 % ; dépenses **prévues** à 100 % (Azure
  prévient dès qu'il calcule qu'on dépassera 70 $ à ce rythme). Les pourcentages portent sur 70 $ : à 80 %, il reste
  encore 44 $ de crédit.
- **Les alertes arrivent avec 8 à 24 h de retard** : elles ne remplacent pas l'arrêt des machines (section 3).
- **Un budget ne compte que les dépenses faites depuis sa création** : en cas de nouveau budget, repartir du solde réel
  (page Education), pas des 100 $.
- **Quand une alerte tombe** :
  1. prévenir l'équipe dans le groupe ;
  2. **arrêter le cluster** (`az aks stop`, section 3) si personne n'en a besoin dans l'heure ;
  3. regarder quelle ressource coûte (Gestion des coûts → par ressource) ;
  4. si les crédits restants ne couvrent pas la démo : basculer sur le cluster k3d (section 5).
- Ne **jamais** créer une ressource à la main dans le groupe : tout passe par Terraform (Sara), pour savoir exactement
  ce qui consomme les crédits. Exceptions : un test de droits, supprimé aussitôt (preuve de SCRUM-41), et le compte de
  stockage de l'état Terraform (section 1.1).

## 5. Staging officiel (AKS) et secours (k3d d'Amira)

**Décision du 15/12 (Laila, PO)** : la démo se fait sur **AKS** ; le cluster **k3d** sur le PC d'Amira est le
**secours** (crédits épuisés, panne d'Azure ou de l'opérateur Tailscale). Les deux clusters ont chacun leur Argo CD,
qui suit `main` : le k3d avec `deploy/argocd/staging.yaml` (overlay `staging`), AKS avec
`deploy/argocd/staging-aks.yaml` (overlay `staging-aks`, qui reprend `staging`). Détails techniques : `docs/cluster.md`.

| | AKS (officiel) | k3d (secours) |
|---|---|---|
| Adresse (réseau Tailscale de l'équipe) | `https://teamslot-staging.tail764250.ts.net` | `https://amira.tail764250.ts.net:8443` |
| Allumé quand | Après `az aks start` (section 3) | Quand le PC d'Amira est allumé et connecté à Tailscale |
| Statut `deploy/staging` sur les commits | **Non** : l'application Argo CD d'AKS n'a pas d'annotations de notification (pour ne pas écrire de statut en double) | Oui |
| Données (comptes, terrains, réservations) | Bases d'AKS | Bases **séparées** : un compte créé sur AKS n'existe pas sur le k3d |

**Avant la démo (la veille et une heure avant)**
1. Si l'équipe répète le soir : régler `GarderAllumeJusqua` (section 3.1).
2. Démarrer AKS (`az aks start`, section 3) et vérifier `Running`. Sans droits Azure : GitHub → **Actions →
   marche-arret → Run workflow → `start`** (section 3.1), puis vérifier dans Actions que le run a réussi.
3. Amira vérifie dans l'Argo CD d'AKS que l'application `teamslot-staging` est **Synced** et **Healthy**, et que les
   Jobs du smoke-test et de l'E2E ont réussi.
4. Ouvrir l'adresse d'AKS depuis le poste de la démo (Tailscale connecté) et se connecter avec les comptes de démo.
5. Si la démo montre l'app gérant : Amira (seule à avoir un accès Kubernetes à AKS, par Azure RBAC) lance le
   `port-forward` de `svc/gerant` sur AKS, et le coupe après la démo.
6. Prévenir Amira pour que son PC reste allumé, branché et connecté à Tailscale : le secours doit être prêt.
7. **Comptes de démo sur le k3d** (la veille, pas au moment de la bascule) : joueur, gérant et admin créés sur le k3d,
   et une connexion testée avec chacun. Le rôle admin vient du Secret `identity-admins` (facultatif dans
   `deploy/k8s/base/identity-service.yaml`) : vérifier qu'il existe **sur les deux clusters**, sinon personne n'est
   admin et la validation des dossiers (SCRUM-137) ne marche pas en secours.

**Basculer vers le k3d (secours)**
1. Amira allume son PC, démarre le cluster k3d et Tailscale, puis vérifie dans l'Argo CD du k3d : **Synced** et
   **Healthy** (il suit `main`, comme AKS).
2. Annoncer à l'équipe (et au professeur pendant la démo) l'adresse du k3d.
3. Se connecter avec les comptes de démo **du k3d**, préparés la veille (étape 7 ci-dessus) : les données ne sont pas
   partagées entre les deux clusters.
4. Le gérant n'a d'Ingress sur aucun des deux clusters : sur le k3d, `port-forward` lancé par Amira (procédure de
   SCRUM-142).

**Revenir sur AKS**
1. `az aks start` (section 3) si le cluster était arrêté ; attendre `Running`.
2. Amira vérifie l'Argo CD d'AKS : **Synced**, **Healthy**, smoke-test et E2E réussis.
3. Annoncer de nouveau l'adresse d'AKS. Après usage, **arrêter AKS à la main** (l'arrêt de nuit n'agit pas, section 3.1).

Une adresse qui ne répond pas n'est pas forcément une panne : vérifier d'abord que Tailscale est connecté, puis
qu'AKS est `Running` (ou que le PC d'Amira est allumé, pour le k3d).

## 6. Pièges connus

| Symptôme | Cause | Correction |
|---|---|---|
| `bash: az: command not found` | Azure CLI pas installé, ou Git Bash ouvert avant l'installation | Installer (section 2.2), puis fermer et rouvrir Git Bash |
| `RequestDisallowedByPolicy` | Région hors de la liste autorisée | Utiliser une des 5 régions de la section 1 |
| `MissingSubscriptionRegistration` | Fournisseur de ressources pas enregistré sur l'abonnement | La propriétaire lance `az provider register --namespace <Fournisseur> --wait`, puis vérifie `Registered` |
| `AuthorizationFailed` | Le rôle ne permet pas l'action (normal pour un Lecteur) | Vérifier son rôle (section 1) ; ne jamais demander « Propriétaire » pour se débloquer |
| `--scope /subscriptions/...` transformé en `C:/Program Files/Git/subscriptions/...` | Git Bash convertit les arguments qui commencent par `/` en chemins Windows | Lancer ces commandes dans **PowerShell** |
| `the following arguments are required: --scope` sur `az role assignment create` | `--resource-group` n'existe plus sur cette commande (Azure CLI 2.9x) | Utiliser `--scope $RG` (section 2.1) |
| `L'opérateur « < » est réservé à une utilisation future` (PowerShell) | Un emplacement de la documentation (`<Prénom>`, `<NOM-DU-CLUSTER>`) a été collé tel quel | Remplacer tout le texte entre `< >`, chevrons compris, par la vraie valeur |
| `az role definition list --name "<rôle personnalisé>"` ne renvoie rien | Un rôle personnalisé n'apparaît que dans les portées où il est attribuable (ici des groupes, pas l'abonnement) | Ajouter `--scope` avec l'identifiant du groupe |
| Fichier JSON écrit par PowerShell 5 pour `az role definition create` | `Set-Content -Encoding utf8` ajoute une marque invisible (BOM) en tête du fichier, que certains outils refusent | Par précaution, écrire le fichier avec `-Encoding ascii` (sans accents dans le JSON) |
| La VM est « arrêtée » mais les coûts continuent | `az vm stop` éteint le système sans libérer la machine | `az vm deallocate` (section 3) |
| La VM du SIEM est encore allumée le matin (arrêt de nuit manqué) | Le runbook n'a pas désalloué la VM (job en échec dans `aa-teamslot-arret-nuit` → Jobs, rôle absent sur `rg-teamslot-siem`, VM rallumée à la main après 22 h 13) ou, avant SCRUM-160, run planifié de `marche-arret` retardé (section 3.1) | Si personne n'en a besoin, la propriétaire (seule habilitée sur `rg-teamslot-siem`) lance `az vm deallocate -g rg-teamslot-siem -n vm-teamslot-siem`, puis vérifie : `az vm get-instance-view -g rg-teamslot-siem -n vm-teamslot-siem --query "instanceView.statuses[?starts_with(code, 'PowerState')].displayStatus" -o tsv` doit afficher `VM deallocated` |
| Après `az vm start`, le SIEM ne reçoit plus rien | Elasticsearch ou Kibana n'ont pas redémarré avec la VM | Depuis un poste autorisé sur `tag:siem` (section 1.2), dans Git Bash, avec le certificat **public** de l'autorité privée du SIEM (`teamslot-siem-ca.crt`, à demander à Laila ; ce n'est pas un secret) : `curl -sS --cacert teamslot-siem-ca.crt -o /dev/null -w '%{http_code}\n' https://teamslot-siem.tail4bd74d.ts.net:9200/` doit afficher `401` (Elasticsearch répond et demande une authentification), et la même commande sur `https://teamslot-siem.tail4bd74d.ts.net:5601/login` doit afficher `200` (page de connexion de Kibana). Le SIEM est sur le tailnet `tail4bd74d`, pas sur celui du k3d. Sinon, prévenir Laila. Ne jamais remplacer `--cacert` par `-k` ni passer outre un avertissement de certificat |
| Le code de vérification n'arrive pas, une réservation ou un paiement ne déclenche rien, sans aucune erreur à l'écran | Kafka a été remis à zéro (disque réparé, cluster recréé) : ses topics n'existent plus. Ils ne sont créés que par le Job `kafka-topics`, un hook PostSync d'Argo CD, donc seulement pendant une synchronisation. Les services écrivent leurs événements dans leur outbox, mais le relais ne peut pas les publier (`UNKNOWN_TOPIC_OR_PARTITION` dans les logs). Cas réel le 16/12 sur AKS et sur le k3d | Amira lance une **synchronisation** de l'application `teamslot-staging` dans l'Argo CD du cluster concerné : le hook recrée les topics, puis les événements en attente partent tout seuls (rien n'est perdu grâce à l'outbox). **Pas** de script lancé à la main dans `kafka-0` : la correction doit passer par GitOps et rester tracée |

## 7. Ce qu'on ne fait jamais

- Coller dans le groupe, une PR, Jira ou le dépôt : un jeton (`az account get-access-token`), un kubeconfig, un code
  de connexion « device code », un mot de passe.
- Écrire dans le dépôt le domaine de l'annuaire, l'identifiant de l'abonnement ou des adresses e-mail.
- Donner le rôle Propriétaire, un rôle sur l'abonnement ou un rôle d'annuaire à une membre.
- Désactiver la MFA ou les paramètres de sécurité par défaut, même pour gagner du temps.
- Joindre à Jira une capture d'Azure non floutée (identifiants d'abonnement et d'annuaire, e-mails).
- Ajouter un secret Azure (`AZURE_CLIENT_SECRET`, `ARM_*`…) dans GitHub : la connexion se fait par OIDC uniquement.
- Donner à `id-github-apply` le rôle Propriétaire ou Administrateur de l'accès utilisateur : une PR fusionnée pourrait
  alors se donner des droits. Élargir un sujet fédéré (`*`, une autre branche) sans relecture d'Aya.

## 8. Qui contacter

| Sujet | Qui |
|---|---|
| Accès, rôles, fournisseurs, abonnement | Aya (propriétaire de l'abonnement) |
| Cluster AKS, Argo CD, cluster k3d de secours | Amira |
| Terraform, budget et alertes de crédits, arrêt de nuit, sécurité | Sara |
| VM du SIEM | Laila |
| Matrice de vérification, preuves des user stories | Laila |
