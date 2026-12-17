# SCRUM-160 : activation en deux étapes après la soutenance.
# Azure for Students autorise North Europe pour Automation ; le SIEM reste en Denmark East.

variable "automation_create_account" {
  description = "Crée le compte et le runbook, sans déclencher automatiquement des opérations."
  type        = bool
  default     = false
}

variable "automation_enable_schedules" {
  description = "Active les horaires après attribution du rôle minimal et vérification du runbook."
  type        = bool
  default     = false

  validation {
    condition     = !var.automation_enable_schedules || var.automation_create_account
    error_message = "Créer et vérifier le compte Automation avant d'activer ses horaires."
  }
}

locals {
  automation_jobs = var.automation_enable_schedules ? {
    vm-evening  = { action = "stop-vm", time = "22:13:00" }
    aks-night   = { action = "stop-aks", time = "23:17:00" }
    aks-morning = { action = "start-aks", time = "08:13:00" }
  } : {}
}

resource "azurerm_automation_account" "night" {
  # checkov:skip=CKV2_AZURE_24:Les jobs cloud nécessitent le service Automation sans Hybrid Worker. Authentification locale désactivée, aucun webhook, identité managée limitée aux deux ressources, revue avant activation.
  count                         = var.automation_create_account ? 1 : 0
  name                          = "aa-teamslot-marche-arret"
  location                      = "northeurope"
  resource_group_name           = data.azurerm_resource_group.staging.name
  sku_name                      = "Basic"
  local_authentication_enabled  = false
  public_network_access_enabled = true

  identity {
    type = "SystemAssigned"
  }

  tags = {
    projet = "teamslot"
    usage  = "marche-arret"
  }
}

# Attribution de rôle hors Terraform par Aya : id-github-apply n'a pas la permission RBAC.
resource "azurerm_automation_runbook" "night" {
  count                   = var.automation_create_account ? 1 : 0
  name                    = "teamslot-marche-arret"
  location                = azurerm_automation_account.night[0].location
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.night[0].name
  runbook_type            = "PowerShell"
  log_verbose             = false
  log_progress            = false
  description             = "Arrêt VM SIEM et démarrage/arrêt AKS par identité managée, horaires UTC."
  content                 = file("${path.module}/automation/marche-arret.ps1")
}

resource "azurerm_automation_variable_string" "hold_until" {
  count                   = var.automation_create_account ? 1 : 0
  name                    = "AKS_GARDER_ALLUME_JUSQUA"
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.night[0].name
  value                   = "1970-01-01"
  encrypted               = true
  description             = "Dernière soirée UTC dont l'arrêt doit être reporté (AAAA-MM-JJ)."

  lifecycle {
    ignore_changes = [value]
  }
}

resource "azurerm_automation_schedule" "night" {
  for_each                = local.automation_jobs
  name                    = "${each.key}-utc"
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.night[0].name
  frequency               = "Day"
  interval                = 1
  timezone                = "UTC"
  # Premier départ demain pour respecter le délai de création du schedule.
  start_time = "${formatdate("YYYY-MM-DD", timeadd(timestamp(), "24h"))}T${each.value.time}Z"

  lifecycle {
    ignore_changes = [start_time]
  }
}

resource "azurerm_automation_job_schedule" "night" {
  for_each                = local.automation_jobs
  resource_group_name     = data.azurerm_resource_group.staging.name
  automation_account_name = azurerm_automation_account.night[0].name
  schedule_name           = azurerm_automation_schedule.night[each.key].name
  runbook_name            = azurerm_automation_runbook.night[0].name

  parameters = {
    action         = each.value.action
    subscriptionid = data.azurerm_client_config.current.subscription_id
  }

  depends_on = [azurerm_automation_variable_string.hold_until]
}
