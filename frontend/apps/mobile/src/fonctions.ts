/**
 * Services facultatifs (profils docker-compose chat, search et teams). Affichés par défaut ; mettre la variable à
 * « false » dans .env.local quand le serveur visé ne les a pas, pour ne pas montrer un écran sans serveur.
 * Ce réglage est seulement visuel : le serveur décide toujours de chaque accès.
 */
export const fonctions = {
  discussions: process.env.EXPO_PUBLIC_CHAT_ENABLED !== 'false',
  recherche: process.env.EXPO_PUBLIC_SEARCH_ENABLED !== 'false',
  equipes: process.env.EXPO_PUBLIC_TEAMS_ENABLED !== 'false',
}
