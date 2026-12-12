/**
 * Heures du terrain : le gérant pense en heure du Maroc, le serveur parle en UTC (contrat : dates ISO 8601 UTC).
 * Le Maroc n'a pas un décalage fixe (UTC+1, mais UTC+0 pendant le ramadan) : on ne code jamais « +1 », on demande
 * au navigateur le décalage du fuseau Africa/Casablanca pour chaque date (base de fuseaux IANA du navigateur).
 */
export const FUSEAU = 'Africa/Casablanca'

/** Premières et dernières heures proposées pour publier des créneaux d'1 h. */
export const PREMIERE_HEURE = 8
export const DERNIERE_HEURE = 23

const parties = new Intl.DateTimeFormat('en-US', {
  timeZone: FUSEAU,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** Décalage (ms) entre l'heure du Maroc et UTC à cet instant. */
function decalage(instant: number): number {
  const p = Object.fromEntries(parties.formatToParts(new Date(instant)).map((x) => [x.type, x.value]))
  const commeUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  return commeUtc - (instant - (instant % 1000))
}

/** « 2026-12-08 » + 20 h (heure du Maroc) → « 2026-12-08T19:00:00.000Z ». */
export function heureLocaleVersUtc(jour: string, heure: number): string {
  const [a, m, j] = jour.split('-').map(Number)
  const devine = Date.UTC(a, m - 1, j, heure)
  let instant = devine - decalage(devine)
  instant = devine - decalage(instant) // deuxième passe : juste si le changement d'heure tombe entre les deux
  return new Date(instant).toISOString()
}

/** Heure du Maroc d'un instant UTC, au format « 20:00 ». */
export function heureLocale(iso: string): string {
  return new Intl.DateTimeFormat('fr-MA', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(iso),
  )
}

/** Heure (0-23) du Maroc d'un instant UTC. */
export function heureDuJour(iso: string): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: FUSEAU, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)))
}

/** Aujourd'hui au Maroc, « AAAA-MM-JJ » (le serveur lit date= comme une journée Africa/Casablanca). */
export function aujourdhuiAuMaroc(maintenant = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU }).format(maintenant)
}

export function jourLisible(jour: string): string {
  const [a, m, j] = jour.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-MA', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(a, m - 1, j, 12)),
  )
}

/** Les n jours à partir d'une date AAAA-MM-JJ (calcul en UTC : pas d'effet du fuseau ni de l'heure d'été). */
export function joursSuivants(depuis: string, n: number): { date: string; jour: string; numero: string }[] {
  const [a, m, j] = depuis.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(a, m - 1, j + i))
    return {
      date: d.toISOString().slice(0, 10),
      jour: new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' }).format(d),
      numero: String(d.getUTCDate()),
    }
  })
}
