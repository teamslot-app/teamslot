# Pilote Fluent Bit AKS (SCRUM-159)

Le pilote lit les seuls fichiers CRI de la passerelle sur les nœuds. Le filtre reconstruit les événements de refus avec une liste de champs autorisés et écarte les autres lignes. Le namespace dédié `logging` autorise le montage en lecture seule de `/var/log/pods`. Le conteneur est non-root et ne reçoit aucun jeton Kubernetes. Le montage reste plus large que les fichiers sélectionnés par Fluent Bit.

Ce dossier reste hors de l'overlay Argo CD pendant la revue. Avant le pilote, confirmer que l'UID 65532 peut lire les fichiers de la passerelle. Faire valider les permissions avec Amira en cas de refus.

Le pilote réutilise le Service `siem-es` créé pour le test dans `siem-aks-test`. Conserver ce Service pendant le pilote, vérifier que son proxy est prêt et comparer le SHA-256 de la CA publique avec celle de la VM. Relever à nouveau le `targetPort` du Service généré par l'opérateur et reporter sa valeur dans `network-policy.yaml` avant de déployer. Le port observé lors du test était 10856 et peut changer. Fluent Bit conserve la vérification du certificat avec le nom Tailscale du SIEM. Vérifier cette validation TLS sur AKS avant le raccordement durable.

Le compte `teamslot-collecteur` existe déjà côté SIEM avec `create_doc` et `auto_configure` sur `teamslot-logs-staging`. Avant de brancher le collecteur, sceller le nom d'utilisateur et le mot de passe sous les clés `ES_USER` et `ES_PASSWORD` du Secret `siem-collecteur-es` dans `logging`, avec le certificat d'AKS. Le Secret est obligatoire pour démarrer le pod.

Valider avec Amira le rendu via `kubectl kustomize deploy/siem/collecteur-aks`, la présence d'un événement de refus dans Elasticsearch, la mémoire et la sortie réseau. Le tampon et les offsets utilisent un volume temporaire. L'audit Kubernetes, la rétention et les règles Kibana restent à traiter.
