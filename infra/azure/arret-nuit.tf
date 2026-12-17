# SCRUM-160 : arrêt de nuit planifié dans Azure, et non plus par GitHub.
# Constat du 15/12 : GitHub lançait les runs planifiés de marche-arret avec 16 à 21 h de retard ; le garde-fou les
# ignorait, donc rien ne s'arrêtait la nuit. Azure, lui, tient l'heure.
#
# - Un compte Azure Automation avec identité managée et un runbook (runbooks/arret-nuit.ps1) :
#   - VM du SIEM désallouée chaque soir à 22 h 13 UTC. Pas de démarrage automatique : le SIEM se démarre à la
#     main, comme avant.
#   - Cluster AKS arrêté à 23 h 17 UTC, démarré à 8 h 13 UTC.
#
# Contraintes de l'abonnement étudiant (apply #44 du 17/12, rien créé) :
# - les comptes Automation n'y sont permis qu'en eastus, eastus2, westus, northeurope, southeastasia et japanwest :
#   le compte est en northeurope, dans rg-teamslot-staging (denmarkeast). Il pilote les ressources par ARM, la
#   région n'y change rien ;
# - l'arrêt automatique DevTestLab (azurerm_dev_test_global_vm_shutdown_schedule) n'existe pas en denmarkeast :
#   la VM est désallouée par le même runbook.
# - marche-arret.yml ne sert plus qu'à l'arrêt et au démarrage manuels (workflow_dispatch).
#
# À faire une fois par Aya (propriétaire), hors Terraform (nos identités ne peuvent ni enregistrer de fournisseur
# ni donner de droits) :
#   az provider register -n Microsoft.Automation
#   principal=$(az automation account show -g rg-teamslot-staging -n aa-teamslot-arret-nuit \
#     --query identity.principalId -o tsv)
#   for groupe in rg-teamslot-staging rg-teamslot-siem; do
#     az role assignment create --assignee-principal-type ServicePrincipal --role "TeamSlot marche-arret staging" \
#       --assignee-object-id "$principal" --scope "$(az group show -n "$groupe" --query id -o tsv)"
#   done
# Ce rôle personnalisé permet déjà de désallouer une VM (Microsoft.Compute/virtualMachines/deallocate/action) :
# il suffit de l'attribuer aussi sur rg-teamslot-siem, comme pour id-github-marche-arret.
# Pas d'output Terraform pour cet identifiant : il apparaîtrait dans le log public de l'apply (comme #369).
# Heures en UTC (= heure du Maroc en décembre).

locals {
  arret_nuit_tags = {
    projet = "teamslot"
    ticket = "SCRUM-160"
  }
}

# --- Compte Automation et runbook ------------------------------------------------------------------------------

resource "azurerm_automation_account" "arret_nuit" {
  #checkov:skip=CKV2_AZURE_24:Aucun webhook ni worker hybride ; authentification locale désactivée (Entra ID seul). Couper l'accès public exigerait un point de terminaison privé payant
  name                = "aa-teamslot-arret-nuit"
  location            = "northeurope" # seule région européenne permise par l'abonnement étudiant (voir en tête)
  resource_group_name = data.azurerm_resource_group.staging.name
  sku_name            = "Basic"

  # Ni clé de compte ni webhook : seules les planifications ci-dessous lancent le runbook.
  local_authentication_enabled = false

  identity {
    type = "SystemAssigned"
  }

  tags = local.arret_nuit_tags
}

resource "azurerm_automation_runbook" "arret_nuit" {
  name                    = "arret-nuit"
  location                = azurerm_automation_account.arret_nuit.location
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  description             = "SCRUM-160 : arrête ou démarre aks-teamslot-staging (Cible=Aks), désalloue vm-teamslot-siem (Cible=Siem)."
  runbook_type            = "PowerShell72"
  log_progress            = false
  log_verbose             = false
  content                 = file("${path.module}/runbooks/arret-nuit.ps1")
  tags                    = local.arret_nuit_tags

  lifecycle {
    # Les liens runbook/planification sont décrits par azurerm_automation_job_schedule ci-dessous.
    ignore_changes = [job_schedule]
  }
}

# Report d'une nuit (soirée de travail, veille de démo) : la valeur se change dans le portail ou avec
# az automation variable update ; Terraform ne la remet jamais à zéro.
resource "azurerm_automation_variable_string" "garder_allume_jusqua" {
  name                    = "GarderAllumeJusqua"
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  description             = "Date (AAAA-MM-JJ) de la soirée où le cluster AKS reste allumé ; « aucun » sinon."
  value                   = "aucun"
  encrypted               = true

  lifecycle {
    ignore_changes = [value]
  }
}

# Première exécution le lendemain de l'apply (Azure exige un début au moins 5 min dans le futur) ; start_time est
# ensuite ignoré pour que chaque plan ne recrée pas les planifications.
resource "azurerm_automation_schedule" "arret_siem" {
  name                    = "arret-siem-22h13"
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  frequency               = "Day"
  interval                = 1
  timezone                = "Etc/UTC"
  start_time              = timeadd(formatdate("YYYY-MM-DD'T'22:13:00Z", timestamp()), "24h")
  description             = "Désallocation de la VM du SIEM chaque soir."

  lifecycle {
    ignore_changes = [start_time]
  }
}

resource "azurerm_automation_schedule" "arret_aks" {
  name                    = "arret-aks-23h17"
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  frequency               = "Day"
  interval                = 1
  timezone                = "Etc/UTC"
  start_time              = timeadd(formatdate("YYYY-MM-DD'T'23:17:00Z", timestamp()), "24h")
  description             = "Arrêt du cluster AKS du staging chaque soir."

  lifecycle {
    ignore_changes = [start_time]
  }
}

resource "azurerm_automation_schedule" "demarrage_aks" {
  name                    = "demarrage-aks-08h13"
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  frequency               = "Day"
  interval                = 1
  timezone                = "Etc/UTC"
  start_time              = timeadd(formatdate("YYYY-MM-DD'T'08:13:00Z", timestamp()), "24h")
  description             = "Démarrage du cluster AKS du staging chaque matin."

  lifecycle {
    ignore_changes = [start_time]
  }
}

resource "azurerm_automation_job_schedule" "arret_aks" {
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  runbook_name            = azurerm_automation_runbook.arret_nuit.name
  schedule_name           = azurerm_automation_schedule.arret_aks.name
  parameters = {
    action = "Stop"
    cible  = "Aks"
  }
}

resource "azurerm_automation_job_schedule" "demarrage_aks" {
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  runbook_name            = azurerm_automation_runbook.arret_nuit.name
  schedule_name           = azurerm_automation_schedule.demarrage_aks.name
  parameters = {
    action = "Start"
    cible  = "Aks"
  }
}

resource "azurerm_automation_job_schedule" "arret_siem" {
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.arret_nuit.name
  runbook_name            = azurerm_automation_runbook.arret_nuit.name
  schedule_name           = azurerm_automation_schedule.arret_siem.name
  parameters = {
    action = "Stop"
    cible  = "Siem"
  }
}
