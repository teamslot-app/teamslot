// Adapté de frontend/apps/teamslot/src/pays.ts (gel du web) : à déplacer dans @teamslot/shared après la soutenance.
// Différences avec le web : drapeau en emoji (pas de fichiers SVG), nom du pays par Intl.DisplayNames
// seulement si le moteur JavaScript du téléphone le fournit (sinon le code du pays, par exemple « FR »).
import {
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
  type CountryCode,
} from 'libphonenumber-js'

export type Pays = { code: CountryCode; nom: string; indicatif: string; drapeau: string }

/** Drapeau emoji : deux « lettres régionales » Unicode formées à partir du code du pays (MA → 🇲🇦). */
function drapeauDe(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map((l) => 0x1f1e6 + l.charCodeAt(0) - 65))
}

function nomsDesPays(): (code: string) => string {
  try {
    const noms = new Intl.DisplayNames(['fr'], { type: 'region' })
    return (code) => noms.of(code) ?? code
  } catch {
    return (code) => (code === 'MA' ? 'Maroc' : code)
  }
}

const nomDe = nomsDesPays()

const tous: Pays[] = getCountries().map((code) => ({
  code,
  nom: nomDe(code),
  indicatif: getCountryCallingCode(code),
  drapeau: drapeauDe(code),
}))

const maroc = tous.find((p) => p.code === 'MA')!

/** Le Maroc en premier (la plupart des joueurs), puis tous les autres par ordre alphabétique français. */
export const PAYS: Pays[] = [
  maroc,
  ...tous.filter((p) => p.code !== 'MA').sort((a, b) => a.nom.localeCompare(b.nom, 'fr')),
]

export const PAYS_PAR_DEFAUT = maroc

/**
 * Numéro saisi + pays choisi → format international (E.164) attendu par le serveur.
 *   Maroc, « 06 45 48 84 42 » → +212645488442   ·   « +33 6… » ou « 0033 6… » : gardé tel quel.
 */
export function composerNumero(pays: Pays, saisie: string): string {
  const brut = saisie.replace(/[\s.()-]/g, '')
  if (brut.startsWith('+')) return brut
  if (brut.startsWith('00')) return `+${brut.slice(2)}`
  return `+${pays.indicatif}${brut.replace(/^0/, '')}`
}

/** Le numéro existe-t-il pour ce pays (bon indicatif, bonne longueur, bon début) ? */
export function numeroValide(pays: Pays, telephone: string): boolean {
  return isValidPhoneNumber(telephone, pays.code) && telephone.startsWith(`+${pays.indicatif}`)
}

/** Recherche dans la liste des pays : par nom, code ou indicatif (« maroc », « MA », « 212 »). */
export function chercherPays(texte: string): Pays[] {
  const t = texte.trim().toLowerCase().replace(/^\+/, '')
  if (!t) return PAYS
  return PAYS.filter(
    (p) =>
      p.nom.toLowerCase().includes(t) || p.code.toLowerCase() === t || p.indicatif.startsWith(t),
  )
}
