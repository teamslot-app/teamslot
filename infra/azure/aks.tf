# SCRUM-151 : cluster AKS du staging (niveau Free, deux nœuds). Voir ADR-018.
# Région denmarkeast : spaincentral n'a aucune taille de machine autorisée pour l'abonnement.
# Aucun output n'expose de kubeconfig.
data "azurerm_client_config" "current" {}

# AZU-0041 : exception justifiée. L'API reste protégée par Entra ID (MFA), compte local désactivé et
# Azure RBAC. Une liste d'IP exposerait des adresses personnelles dans un dépôt public et changerait
# avec les réseaux de l'équipe. Choix à valider par le PO et décrit dans ADR-018.
#trivy:ignore:AZU-0041:exp:2027-01-31
resource "azurerm_kubernetes_cluster" "staging" {
  # SCRUM-152 : exceptions checkov, chacune justifiée (choix d'un staging sur crédits étudiants, ADR-018).
  # Accès à l'API : Entra ID (MFA), compte local désactivé et Azure RBAC ; même choix que AZU-0041 ci-dessus.
  #checkov:skip=CKV_AZURE_6:Pas de liste d'IP : adresses personnelles dans un dépôt public, et changeantes (AZU-0041, ADR-018)
  #checkov:skip=CKV_AZURE_115:Cluster privé impossible sans VPN ni runner dans le réseau virtuel ; API protégée par Entra ID et RBAC (ADR-018)
  #checkov:skip=CKV_AZURE_170:Niveau payant (SLA) inutile pour un staging et payé sur les crédits étudiants
  #checkov:skip=CKV_AZURE_4:Log Analytics est facturé à l'usage ; les journaux de sécurité vont au SIEM (SCRUM-159)
  #checkov:skip=CKV_AZURE_117:Disques déjà chiffrés par Azure (clés gérées par la plateforme) ; une clé à nous exige un Key Vault
  #checkov:skip=CKV_AZURE_227:Chiffrement sur l'hôte : fonction à activer sur l'abonnement (EncryptionAtHost) ; disques déjà chiffrés au repos
  #checkov:skip=CKV_AZURE_226:Disque système éphémère impossible : Standard_B2s_v2 n'a pas de disque local
  #checkov:skip=CKV_AZURE_232:Un seul pool de nœuds : le réserver aux pods système empêcherait les applications de tourner (un 2e pool coûterait des crédits)
  #checkov:skip=CKV_AZURE_168:Faux positif : en réseau overlay, max_pods vaut 250 par défaut (au-dessus de 50)
  #checkov:skip=CKV_AZURE_172:Pilote CSI Secrets Store non utilisé : les secrets sont des secrets scellés (Sealed Secrets)
  #checkov:skip=CKV_AZURE_116:Module Azure Policy : prend de la mémoire sur des nœuds B2s_v2 déjà petits ; à réévaluer avec Amira
  #checkov:skip=CKV_AZURE_171:Mises à jour AKS manuelles et planifiées : le cluster de staging est arrêté chaque nuit et n'a pas la marge pour un nœud supplémentaire pendant une mise à jour automatique (#340)
  name                = "aks-teamslot-staging"
  location            = "denmarkeast"
  resource_group_name = data.azurerm_resource_group.staging.name
  dns_prefix          = "teamslot-staging"
  sku_tier            = "Free"

  # Plus de compte administrateur local : accès par Entra ID (MFA) et rôles Azure RBAC.
  local_account_disabled = true

  default_node_pool {
    upgrade_settings {
      max_surge                     = "10%"
      drain_timeout_in_minutes      = 0
      node_soak_duration_in_minutes = 0
    }

    name            = "system"
    vm_size         = "Standard_B2s_v2"
    node_count      = 2
    os_disk_size_gb = 30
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

  node_os_upgrade_channel = "Unmanaged"

  tags = {
    projet = "teamslot"
    ticket = "SCRUM-151"
  }
}
