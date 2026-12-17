/**
 * Date de naissance tapée « JJ/MM/AAAA » (clavier numérique du téléphone) → « AAAA-MM-JJ » attendu par le
 * serveur, ou null si la date n'existe pas, est avant 1900 ou n'est pas encore passée.
 */
export function dateIso(saisie: string, aujourdhui: Date = new Date()): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(saisie.trim())
  if (!m) return null
  const [, jj, mm, aaaa] = m
  const date = new Date(Date.UTC(Number(aaaa), Number(mm) - 1, Number(jj)))
  if (date.getUTCDate() !== Number(jj) || date.getUTCMonth() !== Number(mm) - 1) return null
  const iso = `${aaaa}-${mm}-${jj}`
  if (iso < '1900-01-01' || iso >= aujourdhui.toISOString().slice(0, 10)) return null
  return iso
}

/** Ajoute les « / » pendant la frappe : « 0103200 » → « 01/03/200 ». */
export function formaterSaisieDate(saisie: string): string {
  const chiffres = saisie.replace(/\D/g, '').slice(0, 8)
  return [chiffres.slice(0, 2), chiffres.slice(2, 4), chiffres.slice(4)].filter(Boolean).join('/')
}
