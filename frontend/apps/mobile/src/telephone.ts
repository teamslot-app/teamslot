// Copie de frontend/apps/teamslot/src/telephone.ts (gel du web) : à déplacer dans @teamslot/shared après la soutenance.
/**
 * Numéro saisi « à la marocaine » → format international attendu par le serveur.
 *   06 45 48 84 42 → +212645488442   ·   00212645488442 → +212645488442   ·   +212645488442 → inchangé
 * Les autres formats sont renvoyés tels quels (espaces, points et tirets retirés) : le serveur décide.
 */
export function versInternational(saisie: string): string {
  const brut = saisie.replace(/[\s.-]/g, '')
  if (/^0[5-7]\d{8}$/.test(brut)) return `+212${brut.slice(1)}`
  if (/^00\d+$/.test(brut)) return `+${brut.slice(2)}`
  return brut
}

/**
 * Numéro masqué pour l'affichage (partage d'écran, démo) : les 4 premiers caractères (indicatif) et les 2 derniers
 * chiffres restent, le reste devient « • ».  +212645488442 → +212 ••••••• 42
 */
export function masquerTelephone(numero: string): string {
  if (numero.length <= 6) return '•'.repeat(numero.length)
  return `${numero.slice(0, 4)} ${'•'.repeat(numero.length - 6)} ${numero.slice(-2)}`
}
