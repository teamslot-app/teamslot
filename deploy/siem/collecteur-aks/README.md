# Collecteur Fluent Bit AKS (SCRUM-159 et SCRUM-161)

Fluent Bit lit les fichiers CRI de la passerelle, des cinq services du staging
et du contrôleur Argo CD. Le namespace dédié logging permet le montage de
/var/log/pods en lecture seule. La liste des chemins du collecteur limite la
lecture aux sources ci-dessous. Le conteneur ne reçoit aucun jeton Kubernetes.

Ce dossier reste hors de l'overlay Argo CD pendant le pilote.

## Exception root du pilote

Sur les nœuds AKS, `/var/log/pods/staging_gateway-*/*/0.log` appartient à `root:root` en mode 0640. L'UID 65532 ne peut pas le lire. Pour le seul pilote, Fluent Bit tourne donc en root (UID et GID 0), avec les protections suivantes :

- `/var/log/pods` monté en lecture seule, système de fichiers racine en lecture seule ;
- `privileged: false`, `allowPrivilegeEscalation: false`, capacités `ALL` retirées, profil seccomp `RuntimeDefault` ;
- aucun jeton Kubernetes, aucune entrée réseau, sortie limitée au DNS et au proxy du SIEM ;
- collecte limitée aux chemins et aux événements explicitement listés ci-dessous.

Exception initiale revue par Amira et Sara. La PR qui ajoute des sources doit être relue avant déploiement. Trivy signale l'exécution en root (AVD-KSV-0012, 0020, 0021, 0029, 0105). Les exceptions de `.trivyignore.yaml` couvrent uniquement `daemonset.yaml` et expirent le 29 décembre 2026. Avant le raccordement durable, remplacer le root par un accès en lecture dédié (groupe ou ACL sur les nœuds) et supprimer ces exceptions.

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

L’overlay AKS active le format logstash pour identity-service et venue-service.
Les trois autres services utilisent déjà ce format. Le tampon et les offsets
utilisent un volume temporaire. Après déploiement, vérifier les pods Fluent Bit
sur les nœuds qui hébergent les sources, ainsi que la mémoire et la sortie SIEM.

## Champs envoyés à Elasticsearch

Chaque ligne conservée contient l’horodatage CRI, service.name et app.evenement.
Fluent Bit reconstruit le document depuis une liste de champs autorisés.

| Source | Filtre | Champs supplémentaires |
|---|---|---|
| Passerelle | Refus 401, 403 et 429 du filtre de sécurité existant | Statut, route normalisée, pseudonyme du client |
| Identity, match, payment et notification | Journal du filtre HTTP désigné pour chaque service | Méthode HTTP connue, code de réponse. Les sondes Actuator sont exclues |
| Venue | Journal du service d’administration des dossiers | Type d’événement. Les identifiants de compte et de dossier sont écartés |
| Argo CD | Phases de synchronisation de l’application teamslot-staging émises par le contrôleur | Nom d’application autorisé et phase de synchronisation |

Les messages bruts, chemins des requêtes applicatives, corps, adresses, jetons et
identifiants de corrélation restent hors du SIEM. La sortie HTTPS et le compte
Elasticsearch existants sont réutilisés. La
[rétention de sept jours](../retention-applicative/README.md) couvre le même index.

## Validation SCRUM-161

1. Exécuter verifier-filtres.py avec Docker pour vérifier les parseurs et
   l’exclusion des champs privés sur des fichiers CRI synthétiques.
2. Sur AKS, effectuer un smoke test autorisé qui parcourt les services, consulter
   un dossier de démonstration avec le compte de démo habilité et relever une
   synchronisation Argo CD. Noter l’heure UTC de chaque événement.
3. Dans Kibana Discover, sélectionner teamslot-logs-staging et vérifier un
   document par source avec service.name, app.evenement et l’horodatage. Joindre
   les preuves dans SCRUM-161 et la matrice. Une capture ne doit contenir que les
   champs autorisés.
4. Pour R2, utiliser les journaux d’un scénario E2E autorisé et vérifier dans
   Kibana la règle existante sur les 403 de la passerelle.
