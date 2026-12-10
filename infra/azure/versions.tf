# SCRUM-43 : versions de Terraform et du fournisseur Azure.
# Le fichier .terraform.lock.hcl (commité) fixe la version exacte et son empreinte.
terraform {
  required_version = "~> 1.17"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 5.16"
    }
  }
}
