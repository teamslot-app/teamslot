// Villes et règles d'affichage reprises du web (frontend/apps/teamslot/src/pages/Recherche.tsx).
export const VILLES = [
  { nom: 'Marrakech', lat: 31.63, lon: -8.008 },
  { nom: 'Casablanca', lat: 33.573, lon: -7.59 },
  { nom: 'Rabat', lat: 34.02, lon: -6.841 },
  { nom: 'Agadir', lat: 30.427, lon: -9.598 },
  { nom: 'Fès', lat: 34.033, lon: -5.0 },
  { nom: 'Tanger', lat: 35.759, lon: -5.834 },
  { nom: 'Meknès', lat: 33.895, lon: -5.555 },
  { nom: 'Oujda', lat: 34.681, lon: -1.908 },
  { nom: 'Kénitra', lat: 34.261, lon: -6.58 },
  { nom: 'Tétouan', lat: 35.578, lon: -5.368 },
  { nom: 'El Jadida', lat: 33.231, lon: -8.5 },
  { nom: 'Laâyoune', lat: 27.125, lon: -13.162 },
] as const

export const RAYONS = [1000, 2000, 5000, 10000, 20000] as const

/** Position arrondie à environ 100 m avant l'envoi : c'est une donnée personnelle (docs/api/search.yaml). */
export const arrondir = (n: number) => Math.round(n * 1000) / 1000

export const distance = (metres: number) =>
  metres < 1000
    ? `${metres} m`
    : `${(metres / 1000).toLocaleString('fr-MA', { maximumFractionDigits: 1 })} km`
