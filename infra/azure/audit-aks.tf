# SCRUM-159 : export des journaux d'audit AKS (kube-audit-admin) vers un compte de stockage dédié, pour le pilote.
# Le plan de contrôle AKS est géré par Azure : Fluent Bit sur les nœuds ne peut pas lire ces journaux. Azure Monitor
# les écrit en blobs (conteneur insights-logs-kube-audit-admin, créé par Azure) et Filebeat, sur la VM du SIEM,
# les lit pour les envoyer à Elasticsearch.
#
# Sécurité :
# - kube-audit-admin seulement (sans les lectures get/list/watch), aucune métrique ;
# - réseau refusé par défaut : seuls Azure Monitor (services Microsoft de confiance) et le sous-réseau du SIEM
#   (point de terminaison de service, même région) accèdent au compte ;
# - HTTPS seul, TLS 1.2 minimum, aucun accès anonyme, pas de SFTP ni d'utilisateur local ;
# - les blobs sont supprimés 7 jours après leur dernière écriture (politique de cycle de vie).

resource "azurerm_storage_account" "audit_aks" {
  #checkov:skip=CKV_AZURE_206:Pilote : Standard LRS demandé, journaux déjà copiés dans Elasticsearch et gardés 7 jours
  #checkov:skip=CKV_AZURE_59:Accès public filtré par network_rules (refus par défaut, sous-réseau du SIEM et services Microsoft de confiance)
  #checkov:skip=CKV2_AZURE_33:Point de terminaison privé payant ; le point de terminaison de service du sous-réseau du SIEM suffit au pilote
  #checkov:skip=CKV2_AZURE_1:Clé gérée par le client : exige un Key Vault ; données déjà chiffrées par Azure (clés de la plateforme)
  #checkov:skip=CKV2_AZURE_40:Filebeat lit les blobs avec un SAS en lecture seule ; Entra ID pour Filebeat à étudier après le pilote
  #checkov:skip=CKV2_AZURE_38:Suppression réversible inutile : blobs écrits par Azure Monitor, supprimés après 7 jours par conception
  #checkov:skip=CKV_AZURE_33:Aucune file d'attente utilisée sur ce compte (blobs seulement)
  name                = "stteamslotaudit5917"
  location            = azurerm_kubernetes_cluster.staging.location
  resource_group_name = data.azurerm_resource_group.staging.name

  account_kind             = "StorageV2"
  account_tier             = "Standard"
  account_replication_type = "LRS"
  access_tier              = "Hot"

  https_traffic_only_enabled       = true
  min_tls_version                  = "TLS1_2"
  allow_nested_items_to_be_public  = false
  cross_tenant_replication_enabled = false
  sftp_enabled                     = false
  local_user_enabled               = false

  # Clé partagée gardée pour émettre le SAS en lecture seule de Filebeat ; tout SAS doit expirer en moins de 7 jours
  # (sinon Azure le journalise).
  shared_access_key_enabled = true
  sas_policy {
    expiration_period = "07.00:00:00"
    expiration_action = "Log"
  }

  network_rules {
    default_action             = "Deny"
    bypass                     = ["AzureServices"]
    virtual_network_subnet_ids = [azurerm_subnet.siem.id]
  }

  tags = {
    projet       = "teamslot"
    env          = "staging"
    ticket       = "SCRUM-159"
    responsable  = "laila"
    supprimer-le = var.siem_date_suppression # même échéance que la VM du SIEM (2027-01-15)
  }
}

resource "azurerm_storage_management_policy" "audit_aks" {
  storage_account_id = azurerm_storage_account.audit_aks.id

  rule {
    name    = "supprimer-audit-7-jours"
    enabled = true

    filters {
      blob_types   = ["blockBlob", "appendBlob"]
      prefix_match = ["insights-logs-kube-audit-admin/"]
    }

    actions {
      base_blob {
        delete_after_days_since_modification_greater_than = 7
      }
    }
  }
}

resource "azurerm_monitor_diagnostic_setting" "aks_audit" {
  name               = "audit-vers-stockage"
  target_resource_id = azurerm_kubernetes_cluster.staging.id
  storage_account_id = azurerm_storage_account.audit_aks.id

  enabled_log {
    category = "kube-audit-admin"
  }
}
