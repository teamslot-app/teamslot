import type { ExpoConfig } from 'expo/config'

// Configuration de l'application mobile joueur (ADR-020, SCRUM-163).
// Aucune adresse de serveur ici : elle viendra de EXPO_PUBLIC_API_URL (.env.local, ignoré par git).
const config: ExpoConfig = {
  name: 'TeamSlot',
  slug: 'teamslot',
  scheme: 'teamslot',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  icon: './assets/icon.png',
  backgroundColor: '#07110d',
  ios: {
    bundleIdentifier: 'ma.teamslot.mobile',
    supportsTablet: false,
  },
  android: {
    package: 'ma.teamslot.mobile',
    // Sans cela, les données de l'application partent dans la sauvegarde Google du téléphone.
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/icone-adaptative.png',
      backgroundColor: '#07110d',
    },
    // Aucune permission demandée pour l'instant (la localisation viendra avec « terrains près de moi »).
    permissions: [],
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    [
      'expo-splash-screen',
      {
        image: './assets/demarrage.png',
        imageWidth: 160,
        backgroundColor: '#07110d',
      },
    ],
  ],
}

export default config
