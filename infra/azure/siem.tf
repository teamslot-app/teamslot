# SCRUM-159 : VM du SIEM (ELK), à part du staging pour ne pas lui prendre de mémoire
# (mesure d'Amira le 12/12 : environ 3 Go libres sur le k3d, ELK en demande autant).
#
# Sécurité :
# - aucune adresse IP publique ; accès seulement par Tailscale (clé passée une fois par az vm run-command,
#   jamais dans custom_data ni dans l'état : voir docs/azure.md, section 1.2) ;
# - NSG : tout est refusé en entrée, y compris depuis le réseau virtuel ;
# - pas de mot de passe : connexion par clé SSH, et seulement à travers Tailscale ;
# - Trusted Launch (démarrage sécurisé et vTPM) ;
# - arrêt automatique chaque soir et date de suppression en étiquette.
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
    arret-auto   = "22:00 UTC"
    arret-nuit   = "oui" # SCRUM-152 : la marche-arrêt de Sara (1 h → 9 h) ne désalloue que les VM qui ont cette étiquette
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
  admin_ssh_key {
    username   = "siemadmin"
    public_key = var.siem_admin_ssh_public_key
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

# Arrêt automatique chaque soir à 22:00 UTC (la VM ne coûte presque rien arrêtée et désallouée).
resource "azurerm_dev_test_global_vm_shutdown_schedule" "siem" {
  virtual_machine_id    = azurerm_linux_virtual_machine.siem.id
  location              = data.azurerm_resource_group.siem.location
  enabled               = true
  daily_recurrence_time = "2200"
  timezone              = "UTC"
  tags                  = local.siem_tags

  notification_settings {
    enabled = false
  }
}

output "siem_ip_privee" {
  description = "Adresse privée de la VM du SIEM (aucune adresse publique : l'accès passe par Tailscale)."
  value       = azurerm_network_interface.siem.private_ip_address
}
