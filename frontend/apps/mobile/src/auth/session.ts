/**
 * Session du joueur, EN MÉMOIRE seulement pour l'instant (comme le web).
 * L'étape « authentification » ajoutera le jeton de rafraîchissement dans expo-secure-store (ADR-020) :
 * jamais AsyncStorage, jamais un fichier, jamais dans les journaux.
 */
export type Tokens = { accessToken: string; refreshToken: string }

let tokens: Tokens | null = null

export const session = {
  accessToken: (): string | null => tokens?.accessToken ?? null,
  estConnecte: (): boolean => tokens !== null,
  ouvrir(paire: Tokens) {
    tokens = { accessToken: paire.accessToken, refreshToken: paire.refreshToken }
  },
  fermer() {
    tokens = null
  },
}
