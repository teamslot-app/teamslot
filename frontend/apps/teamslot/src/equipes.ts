const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** Code d'une équipe (son identifiant), lu dans un code collé ou dans un lien d'invitation. null : rien de valable. */
export function lireCodeEquipe(saisie: string): string | null {
  return UUID.exec(saisie)?.[0].toLowerCase() ?? null
}

/** Lien à envoyer à un joueur : il ouvre la page Équipes avec la demande prête. */
export const lienEquipe = (teamId: string) => `${window.location.origin}/equipes?rejoindre=${teamId}`

export const messageDemande = (statut: number) =>
  statut === 404
    ? 'Équipe introuvable. Vérifie le code avec le capitaine.'
    : statut === 409
      ? 'Tu es déjà dans cette équipe, ou une demande est déjà en attente.'
      : 'Action impossible pour le moment. Réessaie.'
