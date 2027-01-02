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
    // Localisation : demandée seulement à l'appui sur « Autour de moi » (terrains/proximite.tsx), jamais en arrière-plan.
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    // Ajoutées par le modèle Expo, inutiles ici : superposition d'écran et accès aux fichiers du téléphone.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    [
      'expo-image-picker',
      {
        photosPermission: 'TeamSlot ouvre tes photos pour que tu choisisses ta photo de profil.',
        // Galerie seulement : ni appareil photo, ni micro.
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'TeamSlot utilise ta position pour trouver les terrains et les matchs près de toi.',
      },
    ],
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
