# Runbook Azure du staging (SCRUM-157)

Ce document est la **procédure à suivre** pour utiliser le staging TeamSlot : obtenir l'accès à Azure, démarrer et
arrêter le cluster, surveiller les crédits, utiliser le cluster k3d, et savoir qui contacter.
Critère d'acceptation de SCRUM-157 : **une autre membre de l'équipe le suit sans aide et y arrive.**

> **État au 12/12** : le cluster AKS n'est pas encore créé (SCRUM-45/151, Amira). Terraform et son pipeline OIDC sont
> sur `main` (SCRUM-43, section 1.1). **Le staging officiel de la démo est le cluster k3d d'Amira** (décision de Laila, PO, 10/12) :
> c'est lui qu'Argo CD synchronise, à l'adresse de la section 5. Les sections 3 et 4 s'appliqueront quand AKS existera.
>
> Les passages marqués **À COMPLÉTER** dépendent de ces travaux en cours (AKS : Amira ; alertes de crédits : Sara).

## 1. Ce qui existe

| Élément | Valeur | Qui le gère |
|---|---|---|
| Abonnement | Azure for Students : 100 $ de crédits valables 12 mois, sans carte bancaire. **Crédits épuisés = abonnement désactivé.** | Aya (Propriétaire) |
| Annuaire (Entra ID) | Annuaire personnel de l'abonnement (« Répertoire par défaut »). Son domaine n'est **pas** écrit dans le dépôt, qui est public : il est donné dans le groupe privé de l'équipe. | Aya |
| Groupe de ressources | `rg-teamslot-staging`, région `spaincentral`, étiquettes `projet=teamslot`, `env=staging` | Aya (création), Amira et Sara (contenu) |
| Régions autorisées | Imposées par la politique d'Azure for Students : `germanywestcentral`, `denmarkeast`, `spaincentral`, `polandcentral`, `italynorth`. **`francecentral` est refusée** (`RequestDisallowedByPolicy`). | (Azure) |
| Fournisseurs de ressources enregistrés | `Microsoft.Network`, `Microsoft.ContainerService`, `Microsoft.Compute`, `Microsoft.Storage`, `Microsoft.ManagedIdentity` (9/12) | Aya |
| Cluster AKS | **À COMPLÉTER (Amira, SCRUM-151)** : nom, version, taille et nombre de nœuds, niveau Free | Amira |
| Infrastructure as code | Dossier `infra/azure` (Terraform), pipeline `.github/workflows/infra.yml` : détails en section 1.1. Le groupe de ressources est créé hors Terraform : Terraform le **lit** (`data "azurerm_resource_group"`), il ne le crée pas. | Sara |

### Rôles (moindre privilège)

| Qui | Rôle Azure | Portée |
|---|---|---|
| Aya | Propriétaire | Abonnement |
| Amira | Contributeur | `rg-teamslot-staging` seulement |
| Sara | Contributeur | `rg-teamslot-staging` seulement |
| Laila | Lecteur | `rg-teamslot-staging` seulement |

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
| `id-github-plan` | Chaque PR qui touche `infra/azure` | `repo:teamslot-app@333815736/teamslot@1387646603:pull_request` | Lecteur sur le groupe ; Storage Blob Data **Reader** sur le conteneur `tfstate` |
| `id-github-apply` | Push sur `main`, dans l'environnement `azure-staging` | `repo:teamslot-app@333815736/teamslot@1387646603:environment:azure-staging` | Contributeur sur le groupe ; Storage Blob Data **Contributor** sur le conteneur `tfstate` |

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

   On attend `Azure for Students` et `Enabled`.

## 3. Démarrer et arrêter le cluster

Un nœud AKS coûte tant qu'il tourne : **on arrête le cluster quand personne ne s'en sert.** Au niveau Free, le plan de
contrôle est gratuit ; on paie seulement le nœud.

```bash
az aks start -g rg-teamslot-staging -n <NOM-DU-CLUSTER>    # quelques minutes
az aks show  -g rg-teamslot-staging -n <NOM-DU-CLUSTER> --query powerState.code -o tsv   # Running / Stopped
az aks stop  -g rg-teamslot-staging -n <NOM-DU-CLUSTER>
```

- **À COMPLÉTER (Amira, SCRUM-151)** : `<NOM-DU-CLUSTER>`, et les **horaires automatiques** de démarrage et d'arrêt
  (comment ils sont réglés, à quelle heure, comment les suspendre le jour de la démo).
- Après un démarrage : attendre qu'Argo CD ait synchronisé **avant** de tester (statut `deploy/staging` vert sur le
  dernier commit du robot, voir `docs/cd.md`).
- Un pod qui redémarre juste après le démarrage peut être normal (sondes `startupProbe` des services Java). Vérifier à
  nouveau quelques minutes plus tard avant de conclure à une panne.

## 4. Crédits et alertes

- **Où voir le solde** : portail Azure → **Abonnements** → Azure for Students → **Gestion des coûts**. La page de
  l'offre Azure for Students affiche aussi le crédit restant.
- **À COMPLÉTER (Sara)** : le budget et les alertes en place (seuils, destinataires).
- **Quand une alerte tombe** :
  1. prévenir l'équipe dans le groupe ;
  2. **arrêter le cluster** (`az aks stop`, section 3) si personne n'en a besoin dans l'heure ;
  3. regarder quelle ressource coûte (Gestion des coûts → par ressource) ;
  4. si les crédits restants ne couvrent pas la démo : basculer sur le cluster k3d (section 5).
- Ne **jamais** créer une ressource à la main dans le groupe : tout passe par Terraform (Sara), pour savoir exactement
  ce qui consomme les crédits. Exceptions : un test de droits, supprimé aussitôt (preuve de SCRUM-41), et le compte de
  stockage de l'état Terraform (section 1.1).

## 5. Le cluster k3d d'Amira (staging de la démo aujourd'hui, secours ensuite)

**Aujourd'hui**, le cluster k3d sur le PC d'Amira est le staging officiel de la démo (décision de Laila, 10/12).
Argo CD le synchronise avec `deploy/k8s/overlays/staging`. Quand AKS existera, il redeviendra le plan de secours si
Azure n'est pas disponible (crédits épuisés, panne).

- Mise en route, accès par Tailscale et HTTPS : `docs/cluster.md`.
- Adresse du staging k3d : `https://amira.tail764250.ts.net:8443` (réseau Tailscale de l'équipe). Elle ne répond que si
  le PC d'Amira est allumé et connecté : ce n'est pas un bug. **Avant de conclure à une panne, demander à Amira si son
  PC est allumé.**
- Le jour de la démo : prévenir Amira la veille pour que son PC reste allumé, branché et connecté à Tailscale.
- **À COMPLÉTER (Amira, quand AKS existera)** : comment passer d'Argo CD sur le k3d à Argo CD sur AKS (quelle adresse
  annoncer à l'équipe et au professeur), et comment revenir sur le k3d en secours.

## 6. Pièges connus

| Symptôme | Cause | Correction |
|---|---|---|
| `bash: az: command not found` | Azure CLI pas installé, ou Git Bash ouvert avant l'installation | Installer (section 2.2), puis fermer et rouvrir Git Bash |
| `RequestDisallowedByPolicy` | Région hors de la liste autorisée | Utiliser une des 5 régions de la section 1 |
| `MissingSubscriptionRegistration` | Fournisseur de ressources pas enregistré sur l'abonnement | La propriétaire lance `az provider register --namespace <Fournisseur> --wait`, puis vérifie `Registered` |
| `AuthorizationFailed` | Le rôle ne permet pas l'action (normal pour un Lecteur) | Vérifier son rôle (section 1) ; ne jamais demander « Propriétaire » pour se débloquer |
| `--scope /subscriptions/...` transformé en `C:/Program Files/Git/subscriptions/...` | Git Bash convertit les arguments qui commencent par `/` en chemins Windows | Lancer ces commandes dans **PowerShell** |
| `the following arguments are required: --scope` sur `az role assignment create` | `--resource-group` n'existe plus sur cette commande (Azure CLI 2.9x) | Utiliser `--scope $RG` (section 2.1) |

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
| Terraform, budget et alertes de crédits, sécurité | Sara |
| Matrice de vérification, preuves des user stories | Laila |
