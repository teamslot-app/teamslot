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
const abonnes = new Set<() => void>()

function notifier() {
  abonnes.forEach((abonne) => abonne())
}

async function demanderNouvelleSession(): Promise<boolean> {
  const refreshToken =
    tokens?.refreshToken ?? (await SecureStore.getItemAsync(CLE_REFRESH, OPTIONS_COFFRE))
  if (!refreshToken || !baseUrl) return false
  try {
    const reponse = await globalThis.fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    if (!reponse.ok) return false
    const paire = (await reponse.json()) as Tokens
    await session.ouvrir(paire)
    return true
  } catch {
    return false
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
    await session.fermer()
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
