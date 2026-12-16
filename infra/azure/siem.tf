# SCRUM-159 : VM du SIEM (ELK), à part du staging pour ne pas lui prendre de mémoire
# (mesure d'Amira le 12/12 : environ 3 Go libres sur le k3d, ELK en demande autant).
#
# Sécurité :
# - aucune adresse IP publique ; accès seulement par Tailscale (clé passée une fois par az vm run-command,
#   jamais dans custom_data ni dans l'état : voir docs/azure.md, section 1.2) ;
# - NSG : tout est refusé en entrée, y compris depuis le réseau virtuel ;
# - pas de mot de passe : connexion par clé SSH, et seulement à travers Tailscale ;
# - Trusted Launch (démarrage sécurisé et vTPM) ;
# - désallocation nocturne via le workflow marche-arret et date de suppression en étiquette.
#
# Le groupe rg-teamslot-siem est créé hors Terraform par Aya (propriétaire), comme rg-teamslot-staging :
# Terraform le lit sans le posséder.

data "azurerm_resource_group" "siem" {
  name = "rg-teamslot-siem"
}

locals {
  siem_tags = {
    projet       = "teamslot"
    env          = "siem"
    ticket       = "SCRUM-159"
    responsable  = "laila"
    arret-nuit   = "oui" # SCRUM-152 : marche-arret sélectionne les VM à désallouer avec ce tag.
    supprimer-le = var.siem_date_suppression
  }
}

resource "azurerm_virtual_network" "siem" {
  name                = "vnet-teamslot-siem"
  location            = data.azurerm_resource_group.siem.location
  resource_group_name = data.azurerm_resource_group.siem.name
  address_space       = ["10.42.0.0/24"]
  tags                = local.siem_tags
}

resource "azurerm_subnet" "siem" {
  name                 = "snet-siem"
  resource_group_name  = data.azurerm_resource_group.siem.name
  virtual_network_name = azurerm_virtual_network.siem.name
  address_prefixes     = ["10.42.0.0/27"]

  # La VM doit sortir vers Internet (paquets, images Docker, serveur de coordination Tailscale) sans IP publique
  # ni passerelle NAT payante. Les nouveaux sous-réseaux Azure sont privés par défaut : on l'active ici, en clair,
  # pour que ce choix soit relu. Rien n'entre (NSG ci-dessous).
  default_outbound_access_enabled = true

  # SCRUM-159 : Filebeat lit les journaux d'audit AKS dans stteamslotaudit5917 (audit-aks.tf), qui n'accepte que ce
  # sous-réseau. Le trafic vers Azure Storage reste sur le réseau Azure (même région).
  service_endpoint {
    service = "Microsoft.Storage"
  }
}

resource "azurerm_network_security_group" "siem" {
  name                = "nsg-teamslot-siem"
  location            = data.azurerm_resource_group.siem.location
  resource_group_name = data.azurerm_resource_group.siem.name
  tags                = local.siem_tags

  # Les règles par défaut d'Azure autorisent l'entrée depuis le réseau virtuel et l'équilibreur : cette règle,
  # prioritaire, refuse toute entrée. Tailscale n'a besoin d'aucun port entrant (connexions sortantes seulement).
  security_rule {
    name                       = "refuser-toute-entree"
    priority                   = 4096
    direction                  = "Inbound"
    access                     = "Deny"
    protocol                   = "*"
    source_port_range          = "*"
    destination_port_range     = "*"
    source_address_prefix      = "*"
    destination_address_prefix = "*"
  }
}

resource "azurerm_subnet_network_security_group_association" "siem" {
  subnet_id                 = azurerm_subnet.siem.id
  network_security_group_id = azurerm_network_security_group.siem.id
}

# Carte réseau sans adresse IP publique.
resource "azurerm_network_interface" "siem" {
  name                = "nic-teamslot-siem"
  location            = data.azurerm_resource_group.siem.location
  resource_group_name = data.azurerm_resource_group.siem.name
  tags                = local.siem_tags

  ip_configuration {
    name                          = "interne"
    subnet_id                     = azurerm_subnet.siem.id
    private_ip_address_allocation = "Dynamic"
  }
}

resource "azurerm_linux_virtual_machine" "siem" {
  name                  = "vm-teamslot-siem"
  location              = data.azurerm_resource_group.siem.location
  resource_group_name   = data.azurerm_resource_group.siem.name
  size                  = "Standard_B2s" # 2 vCPU, 4 Go : taille autorisée vérifiée par Aya (12/12)
  network_interface_ids = [azurerm_network_interface.siem.id]
  tags                  = local.siem_tags

  admin_username                  = "siemadmin"
  disable_password_authentication = true
  allow_extension_operations      = false
  admin_ssh_key {
    username   = "siemadmin"
    public_key = var.siem_admin_ssh_public_key
  }

  # SCRUM-159 : identité managée sans secret. Aya lui attribue Storage Blob Data Reader sur le seul conteneur
  # insights-logs-kube-audit-admin de stteamslotaudit5917 ; AzCopy (azcopy login --identity) y lit les journaux d'audit AKS.
  identity {
    type = "SystemAssigned"
  }

  # Trusted Launch : démarrage sécurisé et vTPM (image Ubuntu de 2e génération).
  secure_boot_enabled = true
  vtpm_enabled        = true

  # cloud-init sans aucun secret (il finit dans l'état Terraform) : réglages système pour Elasticsearch
  # et mises à jour de sécurité automatiques. Docker, Tailscale et ELK sont installés ensuite, par Tailscale.
  custom_data = base64encode(file("${path.module}/siem-cloud-init.yaml"))

  os_disk {
    name                 = "osdisk-teamslot-siem"
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
    disk_size_gb         = 64
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "latest"
  }
}

output "siem_ip_privee" {
  description = "Adresse privée de la VM du SIEM (aucune adresse publique : l'accès passe par Tailscale)."
  value       = azurerm_network_interface.siem.private_ip_address
}

output "siem_identite_principal_id" {
  description = "Identifiant (principal) de l'identité managée de la VM du SIEM, pour l'attribution du rôle sur le conteneur d'audit."
  value       = azurerm_linux_virtual_machine.siem.identity[0].principal_id
}
