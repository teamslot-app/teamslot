# SCRUM-43 : fournisseur Azure.
# Authentification par OIDC (jeton GitHub Actions, aucun secret). Abonnement, annuaire et identité
# viennent des variables d'environnement ARM_SUBSCRIPTION_ID, ARM_TENANT_ID et ARM_CLIENT_ID de la CI.
provider "azurerm" {
  features {}

  use_oidc = true

  # Nos identités n'ont de droits que sur rg-teamslot-staging : elles ne peuvent pas enregistrer de
  # fournisseurs de ressources sur l'abonnement. ContainerService, Compute et Network sont déjà
  # enregistrés (vérifié le 10/12) ; s'il en manque un, c'est une demande à Aya (propriétaire).
  resource_provider_registrations = "none"
}
