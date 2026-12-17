# Application mobile joueur (`apps/mobile`)

Application **joueur** de TeamSlot en React Native avec **Expo** et **expo-router** (ADR-020, SCRUM-163).
Ce dossier contient pour l'instant le **squelette** : un écran provisoire aux couleurs « Terrain de nuit ».
Les écrans joueur, le client d'API `@teamslot/shared` et la CI mobile arrivent dans les étapes suivantes.

## Prérequis

- Node.js 22 (comme la CI des fronts web).
- Un téléphone Android avec l'application **Expo Go** (gratuite, Play Store), sur le même Wi-Fi que le PC.

## Lancer

```bash
cd frontend/apps/mobile
npm ci
npm start          # affiche un QR code : le scanner avec Expo Go
npm run lint
npm run typecheck
npm test
```

## Organisation

| Dossier ou fichier | Rôle |
|---|---|
| `app/` | écrans ; chaque fichier est une route (expo-router) |
| `src/theme/jetons.ts` | couleurs du thème, seul fichier avec des valeurs hexadécimales |
| `tests/` | tests (jest-expo + Testing Library), hors de `app/` pour ne pas devenir des routes |
| `app.config.ts` | nom, identifiants, réglages Android (`allowBackup: false`, aucune permission) |
| `assets/` | icône et écran de démarrage (ballon dessiné par l'équipe, script Pillow, sans métadonnées) |

## Sécurité

- Jamais d'adresse de serveur dans le dépôt : elle viendra d'un fichier `.env.local`, ignoré par git.
- `android/` et `ios/` sont générés par `expo prebuild` et ignorés par git.
- Le keystore de signature Android (`*.keystore`, `*.jks`) n'entre jamais dans le dépôt ni dans une conversation.
