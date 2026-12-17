import * as SecureStore from 'expo-secure-store'

/**
 * Session du joueur (ADR-020).
 *   - Jeton d'accès (15 min) : EN MÉMOIRE seulement, comme le web.
 *   - Jeton de rafraîchissement (30 jours) : coffre chiffré du téléphone (Keystore Android, Keychain iOS) via
 *     expo-secure-store, lisible seulement quand le téléphone est déverrouillé, jamais sauvegardé ailleurs.
 *     Jamais AsyncStorage, jamais un fichier, jamais dans les journaux.
 *   - Déconnexion : entrée du coffre supprimée ET mémoire vidée.
 */
export type Tokens = { accessToken: string; refreshToken: string }

const CLE_REFRESH = 'teamslot.refresh'
const OPTIONS_COFFRE: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}

let tokens: Tokens | null = null
let refreshEnCours: Promise<boolean> | null = null
let baseUrl = ''
/** Vrai si le dernier rafraîchissement a échoué faute de réseau (serveur injoignable ou trop lent). */
let echecReseau = false
/** Au-delà, on abandonne : un écran vide qui attend sans fin est pire qu'un retour à l'accueil. */
const DELAI_REFRESH_MS = 10_000
const abonnes = new Set<() => void>()

function notifier() {
  abonnes.forEach((abonne) => abonne())
}

async function demanderNouvelleSession(): Promise<boolean> {
  const refreshToken =
    tokens?.refreshToken ?? (await SecureStore.getItemAsync(CLE_REFRESH, OPTIONS_COFFRE))
  echecReseau = false
  if (!refreshToken || !baseUrl) return false
  const abandon = new AbortController()
  const minuteur = setTimeout(() => abandon.abort(), DELAI_REFRESH_MS)
  try {
    const reponse = await globalThis.fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      signal: abandon.signal,
    })
    if (!reponse.ok) return false
    const paire = (await reponse.json()) as Tokens
    await session.ouvrir(paire)
    return true
  } catch {
    echecReseau = true
    return false
  } finally {
    clearTimeout(minuteur)
  }
}

/** Un seul rafraîchissement à la fois : les requêtes qui reçoivent un 401 en même temps attendent le même. */
function refresh(): Promise<boolean> {
  refreshEnCours ??= demanderNouvelleSession().finally(() => {
    refreshEnCours = null
  })
  return refreshEnCours
}

export const session = {
  /** Adresse de la passerelle, pour l'appel /auth/refresh (fixée au démarrage par src/api.ts). */
  configurer(adresse: string) {
    baseUrl = adresse
  },
  accessToken: (): string | null => tokens?.accessToken ?? null,
  estConnecte: (): boolean => tokens !== null,
  async ouvrir(paire: Tokens) {
    tokens = { accessToken: paire.accessToken, refreshToken: paire.refreshToken }
    await SecureStore.setItemAsync(CLE_REFRESH, paire.refreshToken, OPTIONS_COFFRE)
    notifier()
  },
  async fermer() {
    tokens = null
    await SecureStore.deleteItemAsync(CLE_REFRESH, OPTIONS_COFFRE)
    notifier()
  },
  /**
   * Au démarrage de l'application : s'il reste un jeton de rafraîchissement dans le coffre, on demande une
   * nouvelle session au serveur. Refusé (jeton expiré ou révoqué) : on efface le coffre.
   */
  async restaurer(): Promise<boolean> {
    if (tokens) return true
    const present = await SecureStore.getItemAsync(CLE_REFRESH, OPTIONS_COFFRE)
    if (!present) return false
    if (await refresh()) return true
    // Serveur injoignable : on garde le jeton dans le coffre pour réessayer au prochain lancement.
    // Refus du serveur (jeton expiré ou révoqué) : on le supprime.
    if (!echecReseau) await session.fermer()
    return false
  },
  abonner(abonne: () => void) {
    abonnes.add(abonne)
    return () => {
      abonnes.delete(abonne)
    }
  },
  refresh,
}
