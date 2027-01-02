# Services facultatifs du staging

`team-service`, `messaging-service`, `search-service` et `review-service` : équipes, discussions, recherche à
proximité, statistiques. Ce composant Kustomize n'agit que si un overlay le cite.

> **État au 02/01/2027** : les quatre services sont activés dans l'overlay du k3d. Sur AKS, `staging-aks` les garde à 0 pod tant que
> le cluster n'est pas validé : ses pages facultatives s'affichent, mais leurs données ne se chargent pas.

## Avant d'activer : la place dans le cluster

Les quatre pods demandent ensemble **200m de CPU et 1 280 Mi de mémoire**. Les nœuds d'AKS étaient presque pleins le
17/12 (SCRUM-161). Amira vérifie d'abord la place libre :

```bash
kubectl describe nodes | grep -A 8 "Allocated resources"
```

S'il n'y a pas la place, ne pas activer : les pods resteraient « Pending » et l'application Argo CD « Progressing ». Les
quotas d'AKS sont déjà au maximum (6 vCPU sur 6), un nœud de plus n'est donc pas possible.

`staging-aks` reprend l'overlay `staging` : sans son bloc `replicas` à 0, activer ici active **les deux** clusters.

## La carte seule

La recherche et la carte des terrains s'activent sans les trois autres services : un seul pod, **50m de CPU et 320 Mi**.
Suivre les étapes ci-dessous avec ces différences :

- étape 1 : lancer seulement `search-service` ;
- étape 2 : `bash deploy/k8s/components/services-facultatifs/sceller-secrets.sh ~/pub-cert.pem search` ;
- étape 3 : créer seulement la base `search` ;
- étape 4 : citer `../../components/services-facultatifs/recherche` et mettre `fonctions: VITE_SEARCH_ENABLED`.

Pour ajouter les autres services plus tard, **remplacer** cette ligne par `../../components/services-facultatifs`.

Activer **dans les 7 jours** qui suivent le déploiement de venue-service : Kafka efface ensuite l'annonce des terrains de
démo et la carte reste vide. Passé ce délai, changer leurs identifiants d'événement dans `R__demo_data.sql`.

## Étapes, dans cet ordre

1. **Images.** Dans GitHub, Actions : lancer à la main (« Run workflow », branche `main`) `team-service`,
   `messaging-service`, `search-service` et `review-service`. Le robot écrit alors leurs quatre images dans
   `deploy/k8s/overlays/staging/kustomization.yaml`. Vérifier que ces paquets GHCR sont publics, comme les autres.
2. **Secrets.** Depuis la racine du dépôt :
   `bash deploy/k8s/components/services-facultatifs/sceller-secrets.sh ~/pub-cert.pem`. Une PR ajoute les quatre
   fichiers et leurs lignes dans `resources:` de l'overlay `staging`. Attendre la synchronisation d'Argo CD.
3. **Bases.** Amira crée chaque base une fois, avec la commande de `docs/bases-de-donnees.md` (« Ajouter une base
   PostgreSQL dans le staging existant »), en remplaçant `notification` par `team`, `messaging`, `search`, puis
   `review`. À faire sur **chaque** cluster.
4. **Activation.** Une PR ajoute le composant à l'overlay et affiche les pages du front :

   ```yaml
   # deploy/k8s/overlays/staging/kustomization.yaml
   components:
     - ../../components/services-facultatifs
   ```

   ```yaml
   # .github/workflows/teamslot.yml
       with:
         app: teamslot
         fonctions: VITE_TEAMS_ENABLED VITE_CHAT_ENABLED VITE_SEARCH_ENABLED
   ```

   La fusion ne reconstruit pas le front (`teamslot.yml` n'est pas dans ses propres chemins) : quand les pods sont prêts,
   lancer `teamslot` à la main dans Actions (« Run workflow », branche `main`) pour afficher les pages.

5. **Vérification.** Les quatre pods sont `1/1`, puis dans le navigateur : créer une équipe, ouvrir une discussion,
   chercher un terrain, lire ses statistiques.

`search-service` et `review-service` se remplissent avec les événements Kafka encore gardés : les terrains ou les
matchs plus anciens que la rétention de Kafka n'y apparaissent pas.

## Revenir en arrière

Annuler la PR de l'étape 4 : les pods et les pages disparaissent, les bases et leurs données restent.
