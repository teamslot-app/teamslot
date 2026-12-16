# ADR-019 — SIEM du staging TeamSlot

**Statut** — adopté pour le pilote SCRUM-159, 16 décembre 2026.

## Contexte

Les journaux de la passerelle disparaissent avec les pods. L’équipe veut détecter
les refus répétés et les opérations Kubernetes hors automatisation. Le budget
Azure étudiant et la mémoire du staging imposent de limiter la collecte et de
pouvoir désallouer le SIEM indépendamment du cluster.

## Décision

- Elasticsearch et Kibana tournent sur une VM Azure privée, accessible via Tailscale.
- Fluent Bit collecte les refus de la passerelle sur AKS et les transmet en HTTPS
  via le ProxyGroup `siem-egress`. Le pilote lit les journaux des pods par un
  montage en lecture seule dans le namespace dédié `logging`. Les fichiers sont
  détenus par root, avec une exception de pilote revue pour le collecteur.
- Azure Monitor exporte uniquement `kube-audit-admin` dans un stockage dédié.
  AzCopy utilise l’identité managée de la VM et Filebeat transmet les champs
  d’audit autorisés de `staging`. Le stockage et les index d’audit conservent sept
  jours. L’export d’audit et l’indexation peuvent être décalés quand la VM est
  désallouée.
- Elastic Security exécute les trois règles de SCRUM-159 sur les index du
  staging. Les preuves et les tests restants sont consignés dans
  [la matrice](../verification.md).

## Alternatives écartées

- **Wazuh** — ajoute des composants et une charge d’exploitation pour le pilote.
- **Loki et Grafana** — réutiliseraient la stack d’observabilité, avec un travail
  supplémentaire pour les règles et les vues de détection de sécurité attendues.
- **Event Hubs pour l’audit** — adapté au flux continu. La latence du stockage
  Blob est acceptable pour ce pilote à faible volume et limite les ressources
  Azure à exploiter.

## Conséquences

Le pilote couvre les refus de la passerelle et l’audit Kubernetes du namespace
`staging`. La collecte Argo CD, les autres services et la rétention de l’index
applicatif restent à traiter ou à reporter explicitement dans Jira.
