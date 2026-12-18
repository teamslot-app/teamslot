// Jetons du thème « Terrain de nuit », repris de frontend/apps/teamslot/src/index.css.
// Seul fichier de l'application qui contient des couleurs en hexadécimal.
export const couleurs = {
  nuit: '#07110d',
  nuitClaire: '#0c1c14',
  papier: '#f7f6f1',
  sauge: '#a7b1ab',
  citron: '#c7f23a',
  citronVif: '#d6f76a',
  encre: '#111a16',
  alerte: '#ff8a80',
  gazon: '#0e4426',
  gazonTonte: '#145530',
  craie: '#e6ebdc',
  ciel: '#23414c',
  ligne: '#263b30',
  surface: '#11251b',
} as const

/** Polices chargées dans app/_layout.tsx (@expo-google-fonts, licence OFL) : Manrope pour les titres, DM Sans pour le texte. */
export const polices = {
  titre: 'Manrope_800ExtraBold',
  titreGras: 'Manrope_700Bold',
  texte: 'DMSans_400Regular',
  texteMoyen: 'DMSans_500Medium',
  texteGras: 'DMSans_600SemiBold',
} as const

/** Rayons repris du web : 13 px pour les boutons (.bouton-principal), 10 px pour les champs, adaptés à la prise en main mobile. */
export const rayons = { bouton: 13, champ: 10 } as const

/** Hauteurs minimales pour le doigt (web : min-h-14 pour les boutons, min-h-12 pour les champs). */
export const hauteurs = { bouton: 56, champ: 48 } as const
