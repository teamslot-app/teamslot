# SCRUM-160 — marche/arrêt Azure Automation

Microsoft.DevTestLab/schedules ne fonctionne pas en Denmark East ; les trois horaires sont hébergés par Azure Automation dans North Europe, région autorisée aux abonnements Azure for Students. Le runbook agit uniquement via ARM sur les ressources nommées avec une identité managée système, sans secret ni webhook.

| Heure UTC | Action |
|---|---|
| 22:13 | Désallocation de vm-teamslot-siem si arret-nuit = oui |
| 23:17 | Arrêt AKS et désallocation SIEM de rattrapage |
| 08:13 | Démarrage AKS uniquement |

Les fenêtres horaires refusent un arrêt en journée et un démarrage tardif. Un report s'effectue via AKS_GARDER_ALLUME_JUSQUA dans les variables Automation.

## Activation après la soutenance

1. Aya vérifie la disponibilité et l'enregistrement de Microsoft.Automation. L'identité Terraform ne peut pas enregistrer le fournisseur.
2. Par PR relue, mettre automation_create_account à true et conserver automation_enable_schedules à false. Vérifier le plan sans remplacement AKS/VM, puis approuver l'apply.
3. Aya récupère l'identité managée dans son terminal et lui attribue le rôle personnalisé TeamSlot marche-arret staging aux scopes des deux ressources, vm-teamslot-siem et aks-teamslot-staging. Aucun RBAC attribué par Terraform.
4. Exécuter manuellement action=verify, subscriptionid=ID abonnement. Cette action lit seulement les deux états et vérifie le module Az.Accounts (Connect-AzAccount et Invoke-AzRestMethod).
5. Après succès, activer automation_enable_schedules par PR et contrôler les trois horaires. Positionner ensuite la variable GitHub AZURE_AUTOMATION_ACTIVE sur true pour ignorer les horaires GitHub. Les commandes manuelles restent disponibles. Pour revenir en arrière, désactiver les horaires Azure, puis retirer cette variable GitHub.
6. Vérifier deux nuits dans le journal d'activité Azure : Deallocate (22:13), Stop (23:17), Start (08:13), ±15 minutes, et VM SIEM toujours désallouée le matin. Vérifier également le journal des jobs et la consommation.

Le Basic SKU inclut 500 minutes de jobs par abonnement et par mois. Les jobs soumettent les demandes ARM sans attendre plusieurs minutes la fin des opérations ; vérifier l'état final via le journal d'activité. Azure Automation est accessible au service cloud, sans webhook ni authentification locale. Le modèle Private Link nécessite un Hybrid Worker, hors budget du pilote ; l'exception CKV2_AZURE_24 doit être relue avant activation.

Références : [quotas Azure Automation](https://learn.microsoft.com/azure/automation/automation-subscription-limits-faq), [identité managée](https://learn.microsoft.com/azure/automation/create-run-as-account), [planifications](https://learn.microsoft.com/azure/automation/shared-resources/schedules) et [limites Private Link](https://learn.microsoft.com/azure/automation/how-to/private-link-security).
