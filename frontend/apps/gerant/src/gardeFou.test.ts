import { describe, expect, it } from 'vitest'

/**
 * Garde-fou : des règles de sécurité et de thème vérifiées sur TOUS les fichiers de src/, y compris
 * ceux qui seront ajoutés plus tard. Un fichier qui les enfreint fait échouer la CI.
 * import.meta.glob (Vite) lit le texte brut des fichiers, sans dépendre de Node.
 */
const tous = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '../../../packages/ui/src/**/*.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const sources = Object.entries(tous).map(([chemin, texte]) => ({ chemin, texte }))

const regles: [string, RegExp][] = [
  ['couleur en dur (utiliser les jetons de index.css)', /#[0-9a-fA-F]{3,8}\b|rgba?\(/],
  ['style en ligne (bloqué par la CSP de production)', /style=\{/],
  ['HTML injecté (risque XSS)', /dangerouslySetInnerHTML/],
  // Seule exception (SCRUM-146, décision d'Aya du 7/12) : les tuiles et l'attribution OpenStreetMap, voir plus bas.
  [
    'ressource venue d’un autre site (bloquée par la CSP)',
    /https?:\/\/(?!www\.w3\.org|tile\.openstreetmap\.org\/|www\.openstreetmap\.org\/copyright)/,
  ],
  ['stockage du navigateur (jetons : mémoire seulement)', /localStorage|sessionStorage|document\.cookie/],
]

describe('garde-fou', () => {
  it('trouve bien les fichiers à vérifier', () => {
    expect(sources.some((s) => s.chemin.includes('/packages/ui/src/'))).toBe(true)
  })

  it('OpenStreetMap n’apparaît que dans la carte du dossier (CarteOsm.tsx), seule source autorisée par la CSP', () => {
    const fautifs = sources
      .filter((s) => /openstreetmap\.org/.test(s.texte) && !s.chemin.endsWith('/dossier/CarteOsm.tsx'))
      .map((s) => s.chemin)
    expect(fautifs).toEqual([])
  })

  for (const [regle, motif] of regles) {
    it(`aucun fichier : ${regle}`, () => {
      const fautifs = sources.filter((s) => motif.test(s.texte)).map((s) => s.chemin)
      expect(fautifs).toEqual([])
    })
  }
})
