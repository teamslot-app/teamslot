# SCRUM-152 : ERREUR VOLONTAIRE pour prouver que checkov bloque la fusion.
# PR de test en brouillon, à fermer SANS fusionner.
resource "azurerm_storage_account" "test_checkov_public" {
  name                            = "stteamslottestcheckov"
  resource_group_name             = data.azurerm_resource_group.staging.name
  location                        = data.azurerm_resource_group.staging.location
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  public_network_access_enabled   = true
  allow_nested_items_to_be_public = true
  min_tls_version                 = "TLS1_0"
}
