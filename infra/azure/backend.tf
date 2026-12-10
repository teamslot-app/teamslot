# SCRUM-43 : l'état Terraform vit dans Azure (créé à la main, documenté dans docs/azure.md),
# jamais sur un poste ni dans le dépôt. Accès par Entra ID uniquement (clés du compte désactivées) :
# seules les identités OIDC de la CI y ont un rôle de données (plan : lecture, apply : lecture et écriture).
# En local, pas d'accès à l'état : terraform init -backend=false, puis fmt et validate.
terraform {
  backend "azurerm" {
    resource_group_name  = "rg-teamslot-staging"
    storage_account_name = "stteamslottfstate4821"
    container_name       = "tfstate"
    key                  = "staging.tfstate"
    use_oidc             = true
    use_azuread_auth     = true
  }
}
