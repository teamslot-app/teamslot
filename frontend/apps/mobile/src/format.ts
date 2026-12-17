// Copie de frontend/apps/teamslot/src/format.ts (SCRUM-163) : à déplacer dans @teamslot/shared avec celle du web.
const FUSEAU = 'Africa/Casablanca'

type Montant = { amount: number; currency: string }

/** Montant en centimes -> « 150,00 MAD ». Le code de la devise vient du serveur. */
export function formatMontant({ amount, currency }: Montant): string {
  return new Intl.NumberFormat('fr-MA', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  }).format(amount / 100)
}

/** Heure d'un instant ISO (UTC) à Marrakech, quel que soit le fuseau du téléphone : « 18:00 ». */
export function formatHeure(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: FUSEAU,
  }).format(new Date(iso))
}

/** Jour d'un instant ISO (UTC) à Marrakech : « mardi 17 novembre ». */
export function formatJour(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: FUSEAU,
  }).format(new Date(iso))
}

/** Date du jour à Marrakech, au format AAAA-MM-JJ. */
export function dateDuJour(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: FUSEAU })
}

/** Montant sans la devise, pour l'afficher en grand : 12000 -> « 120 », 12050 -> « 120,50 ». */
export function formatChiffre({ amount }: Montant): string {
  return new Intl.NumberFormat('fr-MA', {
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100)
}

/** Les n jours à partir d'une date AAAA-MM-JJ (calcul en UTC : pas d'effet du fuseau ni de l'heure d'été). */
export function joursSuivants(
  depuis: string,
  n: number,
): { date: string; jour: string; numero: string; long: string }[] {
  const [a, m, j] = depuis.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1, j + i))
    return {
      date: d.toISOString().slice(0, 10),
      jour: new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' }).format(d),
      numero: String(d.getUTCDate()),
      // lu par les lecteurs d'écran : « mardi 17 novembre »
      long: new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(d),
    }
  })
}
