# Audit AKS vers le SIEM (SCRUM-159)

Azure Monitor exporte `kube-audit-admin` dans `insights-logs-kube-audit-admin` sur
`stteamslotaudit5917`. Aya donne à l’identité managée de la VM la lecture du seul
conteneur. Voir la section 1.2 de [docs/azure.md](../../../docs/azure.md).

## Installation sur la VM

Depuis la racine du dépôt, copier ce dossier à côté du fichier Compose ELK.
Elasticsearch et Kibana doivent être démarrés et la CA locale disponible.

```bash
scp -r deploy/siem/filebeat-audit siemadmin@teamslot-siem:teamslot-elk/
ssh siemadmin@teamslot-siem 'bash ~/teamslot-elk/filebeat-audit/installer.sh'
```

Le timer systemd lit les blobs modifiés toutes les cinq minutes pendant que la VM tourne.
AzCopy s’authentifie auprès d’Azure par identité managée. Le dossier intermédiaire sous
`~/.local/state/teamslot-siem/audit` est privé. Le fichier brut est temporaire.
Filebeat reçoit uniquement les métadonnées d’audit autorisées de `staging`, avec
pseudonymisation des identités. Les corps de requête et de réponse, les adresses
source et l’URI sont exclus. La clé Elasticsearch est locale et limitée à
l’écriture sur `teamslot-audit-staging-*`. Les index quotidiens expirent après
sept jours, et les lots locaux après huit jours.

L’identifiant de document est dérivé de `auditID` et de l’étape d’audit. Relire un
même événement ne crée pas un nouveau document. Des étapes différentes d’un même
appel restent distinctes. R3 utilise `ResponseComplete` afin de ne pas alerter à
chaque étape.

Filebeat distingue les instantanés par leur chemin immuable, dont le nom dépend
du contenu complet. Une nouvelle version d’un blob horaire peut avoir le même
début que la précédente. Le passage à cet identifiant de collecte relit les
instantanés conservés localement, avec les mêmes identifiants de documents.

## Vérification

```bash
systemctl is-active teamslot-audit.timer
systemctl show teamslot-audit.service -p Result
sudo docker ps --filter name=teamslot-siem-filebeat-audit
```

Dans Kibana, interroger `teamslot-audit-staging-*`. Le filtre
`kubernetes.audit.objectRef.resource:"secrets"` doit retourner uniquement les
métadonnées autorisées lorsqu’il existe des événements correspondants.

Pour la preuve réelle de R3, choisir un événement de maintenance autorisé hors
automatisation dans `staging`. Si aucun n’est disponible, une personne déjà
habilitée peut effectuer une validation serveur d’un pod de démonstration dans
un contexte AKS vérifié en utilisant `--dry-run=server`, puis communiquer l’heure
UTC. Vérifier l’arrivée de la trace et une alerte `TeamSlot R3` dans Security.
L’export `kube-audit-admin` peut omettre les opérations effectuées via une requête
de lecture. La création de pod est le cas de validation de référence.
