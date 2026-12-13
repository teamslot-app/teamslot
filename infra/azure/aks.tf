# SCRUM-151 : cluster AKS du staging (niveau Free, deux nœuds). Voir ADR-018.
# Région denmarkeast : spaincentral n'a aucune taille de machine autorisée pour l'abonnement.
# Aucun output n'expose de kubeconfig.
data "azurerm_client_config" "current" {}

# AZU-0041 : exception justifiée. L'API reste protégée par Entra ID (MFA), compte local désactivé et
# Azure RBAC. Une liste d'IP exposerait des adresses personnelles dans un dépôt public et changerait
# avec les réseaux de l'équipe. Choix à valider par le PO et décrit dans ADR-018.
#trivy:ignore:AZU-0041:exp:2027-01-31
resource "azurerm_kubernetes_cluster" "staging" {
  name                = "aks-teamslot-staging"
  location            = "denmarkeast"
  resource_group_name = data.azurerm_resource_group.staging.name
  dns_prefix          = "teamslot-staging"
  sku_tier            = "Free"

  # Plus de compte administrateur local : accès par Entra ID (MFA) et rôles Azure RBAC.
  local_account_disabled = true

  default_node_pool {
    name            = "system"
    vm_size         = "Standard_B2s_v2"
    node_count      = 2
    os_disk_size_gb = 30

    upgrade_settings {
      max_surge       = "0"
      max_unavailable = "1"
    }
  }

  identity {
    type = "SystemAssigned"
  }

  network_profile {
    network_plugin      = "azure"
    network_plugin_mode = "overlay"
    network_policy      = "calico"
  }

  azure_active_directory_role_based_access_control {
    azure_rbac_enabled = true
    tenant_id          = data.azurerm_client_config.current.tenant_id
  }

  node_provisioning_profile {
    mode = "Manual"
  }

  automatic_upgrade_channel = "patch"
  node_os_upgrade_channel   = "NodeImage"

  tags = {
    projet = "teamslot"
    ticket = "SCRUM-151"
  }
}
