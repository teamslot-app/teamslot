/**
 * SCRUM-146 — règles du dossier vérifiées AVANT l'envoi, pour aider le propriétaire. Elles reprennent le contrat
 * (docs/api/venue.yaml) et venue-service (DossierTerrainService), mais ne protègent rien : c'est le serveur qui juge
 * (type lu dans les premiers octets du fichier, taille, nombre de photos, métadonnées EXIF effacées).
 */

export const TAILLE_MAX = 5 * 1024 * 1024
export const PHOTOS_MAX = 6
export const TYPES_PHOTO = ['image/jpeg', 'image/png', 'image/webp'] as const
export const TYPES_PATENTE = ['application/pdf', 'image/jpeg', 'image/png'] as const
export const LONGUEURS = { nom: 120, description: 2000, adresse: 255, equipement: 80 } as const
export const EQUIPEMENTS_MAX = 20

export const ETAPES = ['Le terrain', 'La localisation', 'Les photos', 'La patente', 'Récapitulatif'] as const
export type NumeroEtape = 0 | 1 | 2 | 3 | 4

/** Refus d'un fichier choisi, ou null s'il peut partir. */
export function refusFichier(fichier: File, types: readonly string[], libelleTypes: string): string | null {
  if (!types.includes(fichier.type)) return `« ${fichier.name} » n'est pas ${libelleTypes}.`
  if (fichier.size > TAILLE_MAX) return `« ${fichier.name} » dépasse 5 Mo.`
  if (fichier.size === 0) return `« ${fichier.name} » est vide.`
  return null
}

/**
 * Prix saisi en dirhams (« 150 », « 150,50 » ou « 150.5 ») vers des centimes, comme le contrat (Money.amount).
 * null si la saisie n'est pas un montant positif avec au plus deux décimales.
 */
export function centimes(saisie: string): number | null {
  const texte = saisie.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(texte)) return null
  return Math.round(Number(texte) * 100)
}

/** Centimes vers la saisie en dirhams (« 150 » ou « 150,50 »). */
export function enDirhams(montant: number | undefined): string {
  if (montant === undefined) return ''
  const dirhams = montant / 100
  return Number.isInteger(dirhams) ? String(dirhams) : dirhams.toFixed(2).replace('.', ',')
}

export function coordonnee(saisie: string, limite: 90 | 180): number | null {
  const texte = saisie.trim().replace(',', '.')
  if (!/^-?\d{1,3}(\.\d+)?$/.test(texte)) return null
  const valeur = Number(texte)
  return Math.abs(valeur) <= limite ? valeur : null
}

/**
 * Le serveur liste ce qui manque à l'envoi (409 application-incomplete, champ « missing ») : on renvoie
 * le propriétaire à la première étape concernée.
 */
const ETAPE_DU_MANQUE: Record<string, NumeroEtape> = {
  nom: 0,
  'prix par heure': 0,
  adresse: 1,
  'position sur la carte': 1,
  'au moins une photo': 2,
  patente: 3,
}

export function etapeDesManques(manques: readonly string[]): NumeroEtape {
  const etapes = manques.map((m) => ETAPE_DU_MANQUE[m]).filter((e): e is NumeroEtape => e !== undefined)
  return etapes.length ? (Math.min(...etapes) as NumeroEtape) : 4
}

export function tailleLisible(octets: number): string {
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} ko`
  return `${(octets / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`
}
