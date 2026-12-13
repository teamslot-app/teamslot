# SCRUM-159 : variables de la VM du SIEM. Aucune n'est secrète : valeurs par défaut écrites ici et relues dans la PR
# (les fichiers *.tfvars sont ignorés par .gitignore, pour qu'aucun secret n'y soit jamais commité).

variable "siem_admin_ssh_public_key" {
  description = "Clé SSH PUBLIQUE (RSA 4096) de l'administratrice de la VM du SIEM. La clé privée ne quitte jamais son poste."
  type        = string
  default     = "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAACAQDxYCLWK8bu9nfcFL77YpAs7h/T/wDjBwOwfylJPT87sql7rDlKWjhYQVoi9DybmcgCj/1cRg0MgLAPqSJVYzC0enKBZp291UWKVopGByhTjz0ce+pE7MmvSgxY+R9l3OZLywiuEHKVCjMrKu4BBfa0gpxT5+57zVpA0OwMRJLAHKPeoYkFl3h97uCXimZ2+b0R0jYc9L2DahoUQWffXCqzQMZbGiFRcBdpWIKoDeBncyjW+gtOtwnNOOdCufJHw4POJMvTjjF2MGDU4YwbHRB5k31BX4WhzI8zMd0EQ4ew7TzJWSckK0jOG8Wb4Wff4dVtcLnrVWVKq1r4/PdwQHkOsRFVeSbfTMs4NHq8bJUjCg/4yBlaEDwaLR8jYv2nF7/I0fRgz+r90LE/fJ54fQS65LwahPKEzbB/OWFKEA4lqpZnUUDWgMSzApqwDXL5qbk+EtFAixp/XExemRMO/BlrAPtdVoV8L/KvA0RRHO1EWe2FsVFaHUpYpVnEE/3B7siFTmUd4II2WP7bnMIglothalJ5PKIosKVo5cp0OyJ4b7QX+U0/eD6olUHsdf+/PFY4VyLC/FLVveHVaOmg2gqM/gjtmfuM3kiBIxuaBYKwQbxWa0UKeVwh4cEAS06imHi2OG0TOznMblNlFlSMR0KicOTqcRia1cSh926ZamZwPw== laila-siem"

  validation {
    condition     = startswith(var.siem_admin_ssh_public_key, "ssh-rsa ")
    error_message = "Une clé publique RSA est attendue (ligne qui commence par « ssh-rsa »), jamais une clé privée."
  }
}

variable "siem_date_suppression" {
  description = "Date (AAAA-MM-JJ) à laquelle la VM du SIEM doit être supprimée (retrait de siem.tf par une PR)."
  type        = string
  default     = "2027-01-15" # après la soutenance

  validation {
    condition     = can(regex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$", var.siem_date_suppression))
    error_message = "Format attendu : AAAA-MM-JJ."
  }
}
