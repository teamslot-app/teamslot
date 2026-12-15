# Pilote Fluent Bit AKS (SCRUM-159)

Le pilote lit les seuls fichiers CRI de la passerelle sur les nœuds. Le filtre reconstruit les événements de refus (401, 403, 429) avec une liste de champs autorisés et écarte les autres lignes. Le namespace dédié `logging` autorise le montage en lecture seule de `/var/log/pods`. Le conteneur ne reçoit aucun jeton Kubernetes. Le montage reste plus large que les fichiers sélectionnés par Fluent Bit.

Ce dossier reste hors de l'overlay Argo CD pendant le pilote.

## Exception root du pilote

Sur les nœuds AKS, `/var/log/pods/staging_gateway-*/*/0.log` appartient à `root:root` en mode 0640. L'UID 65532 ne peut pas le lire. Pour le seul pilote, Fluent Bit tourne donc en root (UID et GID 0), avec les protections suivantes :

- `/var/log/pods` monté en lecture seule, système de fichiers racine en lecture seule ;
- `privileged: false`, `allowPrivilegeEscalation: false`, capacités `ALL` retirées, profil seccomp `RuntimeDefault` ;
- aucun jeton Kubernetes, aucune entrée réseau, sortie limitée au DNS et au proxy du SIEM ;
- collecte limitée aux événements de refus de la passerelle.

Exception revue par Amira et Sara. Trivy signale l'exécution en root (AVD-KSV-0012, 0020, 0021, 0029, 0105). Les exceptions de `.trivyignore.yaml` couvrent uniquement `daemonset.yaml` et expirent le 29 décembre 2026. Avant le raccordement durable, remplacer le root par un accès en lecture dédié (groupe ou ACL sur les nœuds) et supprimer ces exceptions.

## Sortie vers le SIEM

Le collecteur utilise son propre Service `siem-es-collecteur` dans `logging`, de type `ExternalName`, rattaché au ProxyGroup `siem-egress`. Trivy le signale (AVD-KSV-0108). L'exception couvre uniquement `service-siem-es.yaml` et expire le 29 décembre 2026. Fluent Bit conserve la vérification du certificat avec le nom Tailscale du SIEM. Avant le pilote, comparer le SHA-256 de `ca.crt` avec la CA de la VM.

L'opérateur attribue au proxy un port interne (`targetPort`) qui peut changer si le Service est recréé. La NetworkPolicy `fluent-bit-only-to-siem` doit autoriser ce port, pas 9200.

Le Secret `siem-collecteur-es` (clés `ES_USER` et `ES_PASSWORD`, compte `teamslot-collecteur`) est fourni par le SealedSecret `sealed-secrets/siem-collecteur-es.yaml`, scellé avec le certificat d'AKS. Le Secret est obligatoire pour démarrer le pod.

## Ordre de déploiement avec Amira

```bash
AKS_CONTEXT=aks-teamslot-staging
D=deploy/siem/collecteur-aks

# 1. Namespace, Secret et Service seuls, sans Fluent Bit.
kubectl --context "$AKS_CONTEXT" apply -f "$D/namespace.yaml" -f "$D/sealed-secrets/siem-collecteur-es.yaml" -f "$D/service-siem-es.yaml"

# 2. Relever le port interne du proxy une fois le Service réconcilié.
kubectl --context "$AKS_CONTEXT" get svc -n tailscale -l tailscale.com/parent-resource=siem-es-collecteur -o jsonpath='{.items[0].spec.ports[0].targetPort}{"\n"}'

# 3. Reporter ce port dans network-policy.yaml s'il diffère, puis vérifier le rendu.
kubectl kustomize "$D"

# 4. Démarrer Fluent Bit.
kubectl --context "$AKS_CONTEXT" apply -k "$D"
kubectl --context "$AKS_CONTEXT" -n logging rollout status daemonset/fluent-bit --timeout=180s
```

Valider ensuite avec Amira la présence d'un événement de refus dans Elasticsearch, la mémoire et la sortie réseau. Le tampon et les offsets utilisent un volume temporaire. L'audit Kubernetes, la rétention et les règles Kibana restent à traiter.
