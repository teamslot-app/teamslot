# SCRUM-152 : ERREUR VOLONTAIRE pour prouver que checkov bloque la fusion.
# PR de test en brouillon, à fermer SANS fusionner.
# Terraform accepte ce code (validate et plan passent) : seul checkov voit le risque.
resource "azurerm_storage_account" "test_checkov_public" {
  name                            = "stteamslottestcheckov"
  resource_group_name             = data.azurerm_resource_group.staging.name
  location                        = data.azurerm_resource_group.staging.location
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  min_tls_version                 = "TLS1_2"
  public_network_access           = "Enabled"
  allow_nested_items_to_be_public = true
}
