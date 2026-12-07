/**
 * Projection « Web Mercator » des tuiles OpenStreetMap : à un zoom z, le monde est un carré de 2^z × 2^z tuiles
 * de 256 pixels. Ces fonctions passent d'une position (latitude, longitude) à un pixel de ce carré, et inversement.
 */
export const TUILE = 256
export const ZOOM_MIN = 5
export const ZOOM_MAX = 18
/** Au-delà, la projection n'est plus définie (les pôles partent à l'infini). */
const LATITUDE_MAX = 85.05112878

export type Point = { latitude: number; longitude: number }

/** Vue de départ quand le terrain n'est pas encore placé : tout le Maroc. */
export const CENTRE_MAROC: Point = { latitude: 31.79, longitude: -7.09 }
export type Pixel = { x: number; y: number }

const cote = (zoom: number) => TUILE * 2 ** zoom
const borne = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function versPixel({ latitude, longitude }: Point, zoom: number): Pixel {
  const lat = (borne(latitude, -LATITUDE_MAX, LATITUDE_MAX) * Math.PI) / 180
  return {
    x: ((longitude + 180) / 360) * cote(zoom),
    y: ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * cote(zoom),
  }
}

export function versPoint({ x, y }: Pixel, zoom: number): Point {
  const n = Math.PI * (1 - (2 * y) / cote(zoom))
  const longitude = (x / cote(zoom)) * 360 - 180
  return {
    latitude: (Math.atan(Math.sinh(n)) * 180) / Math.PI,
    // une longitude hors de [-180, 180] (carte qui a fait le tour du monde) est ramenée dans l'intervalle
    longitude: ((((longitude + 180) % 360) + 360) % 360) - 180,
  }
}

/** Arrondi à 6 décimales (environ 10 cm) : assez pour un terrain, et lisible. */
export const arrondi = (v: number) => Math.round(v * 1e6) / 1e6
