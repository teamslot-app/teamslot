# SCRUM-43 : le groupe de ressources est créé hors Terraform (SCRUM-41, par Aya, propriétaire).
# On le lit sans jamais le posséder : aucun plan ne peut le modifier ni le supprimer.
# Les autres fichiers (aks.tf…) y placent leurs ressources avec .name et .location.
data "azurerm_resource_group" "staging" {
  name = "rg-teamslot-staging"
}

output "resource_group" {
  description = "Groupe lu par Terraform : preuve que la CI s'authentifie et lit Azure par OIDC."
  value = {
    name     = data.azurerm_resource_group.staging.name
    location = data.azurerm_resource_group.staging.location
  }
}
