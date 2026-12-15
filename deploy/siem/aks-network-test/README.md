# Vérifier AKS → Elasticsearch (SCRUM-159)

Ce test complète la preuve obtenue depuis k3d. Le Job envoie une requête HTTPS anonyme à Elasticsearch via le ProxyGroup Tailscale `siem-egress`. `curl --connect-to` garde le nom Tailscale pour la vérification TLS et dirige la connexion vers le Service Kubernetes. Le Job réussit uniquement sur HTTP 401, qui confirme que le pod atteint Elasticsearch et que le service demande une authentification.

Trivy signale le Service `ExternalName` requis par l'opérateur (AVD-KSV-0108). L'exception proposée dans `.trivyignore.yaml` couvre uniquement `service-siem-es.yaml` et expire le 29 décembre 2026. Ce Service porte le nom du proxy interne une fois réconcilié par l'opérateur. La sortie du Job est limitée à ce proxy sur son port interne, avec validation TLS au nom du SIEM. Supprimer l'exception lorsque ce test temporaire est retiré du dépôt.

## Avant la séance

- Vérifier que l'opérateur AKS peut joindre la VM dans son tailnet. Un simple partage de machine à une personne sur un autre tailnet ne donne pas accès au proxy étiqueté d'AKS.
- Faire valider par l'administratrice du tailnet la propriété de `tag:k8s-egress-siem` par le tag réel de l'opérateur et l'accès de ce seul tag de sortie à `tag:siem` sur TCP 9200. Voir les [tags de l'opérateur](https://tailscale.com/docs/kubernetes-operator/reference/tags) et la [sortie Kubernetes](https://tailscale.com/docs/kubernetes-operator/egress).
- Le fichier `ca.crt` contient uniquement le certificat public du SIEM. Comparer son empreinte à celle du fichier `~/.local/state/teamslot-siem/tls/ca.crt` sur la VM. Si la CA a changé, remplacer la copie du dépôt avant le test.
- Choisir explicitement le contexte AKS avec Amira. Ce dossier est indépendant des overlays Argo CD et utilise le namespace temporaire `siem-aks-test`. Aya démarre la VM pour le créneau. Relancer ensuite Elasticsearch sur la VM via le runbook du SIEM.

## Lancer le test avec Amira

```bash
kubectl config get-contexts
# Renseigner AKS_CONTEXT avec le nom du contexte validé par Amira.
kubectl --context "${AKS_CONTEXT:?renseigner le contexte AKS}" apply -k deploy/siem/aks-network-test
kubectl --context "$AKS_CONTEXT" -n siem-aks-test wait --for=condition=complete job/siem-https-probe --timeout=250s
kubectl --context "$AKS_CONTEXT" -n siem-aks-test logs job/siem-https-probe --all-pods=true
```

Conserver la sortie du Job comme preuve du trajet. En cas d'échec, consulter les logs des pods du Job et vérifier que le Service `siem-es` a été réconcilié et que le proxy correspondant est prêt. Une erreur TLS doit être corrigée avant de poursuivre.

Après avoir relevé la preuve, retirer les ressources du test avec `kubectl --context "$AKS_CONTEXT" delete -k deploy/siem/aks-network-test`. Aya désalloue ensuite la VM si la séance est terminée.

## Port interne du ProxyGroup

Le Service `siem-es` passe par le ProxyGroup `siem-egress`. Le port Elasticsearch côté Tailscale reste 9200, mais la NetworkPolicy `probe-egress` doit autoriser le port interne du proxy. Ce port valait 10856 lors du test du 15/12. L'opérateur l'attribue, et il peut changer si le Service est recréé. Avant chaque lancement, relever ce port :

    kubectl --context "$AKS_CONTEXT" get svc -n tailscale -l tailscale.com/parent-resource=siem-es -o jsonpath='{.items[0].spec.ports[0].targetPort}{"\n"}'

S'il diffère de la valeur dans `egress.yaml`, mettre à jour `egress.yaml` avant de lancer le Job.
