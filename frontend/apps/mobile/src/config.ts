/**
 * Adresse de la passerelle (ADR-020). Sur mobile, il n'y a pas de « même origine » comme sur le web :
 * l'adresse complète vient de EXPO_PUBLIC_API_URL, dans un fichier .env.local ignoré par git
 * (l'adresse du staging ne va jamais dans le dépôt).
 *
 * Règle de sécurité : https obligatoire, sauf pour une adresse locale de développement
 * (ce PC, le Wi-Fi de la maison ou l'émulateur Android), où la passerelle de docker-compose parle en http.
 */

/** Adresses où http est accepté : localhost, 127.x, 10.x, 172.16 à 172.31, 192.168.x (réseaux privés, RFC 1918). */
function estAdresseLocale(hote: string): boolean {
  if (hote === 'localhost') return true
  const octets = hote.split('.').map(Number)
  if (octets.length !== 4 || octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return false
  }
  const [a, b] = octets
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

export class ConfigurationInvalide extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigurationInvalide'
  }
}

/** Vérifie l'adresse et la renvoie sans « / » final. Lève ConfigurationInvalide avec un message clair sinon. */
export function lireApiUrl(valeur: string | undefined): string {
  const adresse = valeur?.trim()
  if (!adresse) {
    throw new ConfigurationInvalide(
      'Adresse de la passerelle absente : ajoute EXPO_PUBLIC_API_URL dans frontend/apps/mobile/.env.local.',
    )
  }
  const morceaux = /^(https?):\/\/([^/:?#@]+)(:\d{1,5})?\/?$/i.exec(adresse)
  if (!morceaux) {
    throw new ConfigurationInvalide(
      'EXPO_PUBLIC_API_URL doit être une adresse complète sans chemin, par exemple https://api.exemple.ma.',
    )
  }
  const [, schema, hote] = morceaux
  if (schema.toLowerCase() === 'http' && !estAdresseLocale(hote.toLowerCase())) {
    throw new ConfigurationInvalide(
      'EXPO_PUBLIC_API_URL doit utiliser https : http n’est accepté que pour une adresse locale de développement.',
    )
  }
  return adresse.replace(/\/$/, '')
}

/**
 * Lue à l'appel (et non à l'import) pour que l'écran racine puisse afficher l'erreur au lieu de planter.
 * Expo remplace process.env.EXPO_PUBLIC_API_URL par sa valeur au moment du build : il faut l'écrire en entier.
 */
export function apiUrl(): string {
  return lireApiUrl(process.env.EXPO_PUBLIC_API_URL)
}
