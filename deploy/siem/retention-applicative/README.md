# Rétention des journaux applicatifs du staging

Les documents de `teamslot-logs-staging` expirent sept jours après leur
`@timestamp`. La purge vérifie l’âge des documents toutes les heures pendant
que la VM est allumée. Elle reprend au redémarrage de la VM et d’Elasticsearch.
Le traitement conserve le même index pour la passerelle, les services et Argo CD.
La clé Elasticsearch est locale à la VM et limitée à la lecture et à la
suppression dans cet index. L’audit AKS garde sa politique distincte.

## Installation sur la VM SIEM

Depuis la racine du dépôt, copier ce dossier à côté du fichier Compose ELK.
Elasticsearch doit être démarré et la CA locale disponible.

```bash
scp -r deploy/siem/retention-applicative siemadmin@teamslot-siem:teamslot-elk/
ssh siemadmin@teamslot-siem
cd ~/teamslot-elk/retention-applicative
if [ ! -f ~/.local/state/teamslot-siem/retention-applicative.key ]; then
  python3 retention.py --preparer
fi
python3 retention.py
```

Le dernier appel affiche le nombre de documents expirés. Après cette vérification,
installer et activer les unités.

```bash
sudo systemd-analyze verify teamslot-retention-applicative.{service,timer}
sudo install -m 644 teamslot-retention-applicative.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start teamslot-retention-applicative.service
sudo systemctl enable --now teamslot-retention-applicative.timer
systemctl show teamslot-retention-applicative.service -p Result
systemctl is-active teamslot-retention-applicative.timer
```

La suppression de la VM reste prévue le **15 janvier 2027**. Les preuves de la
soutenance sont conservées dans Jira et la matrice de vérification du dépôt.
