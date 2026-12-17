# Application mobile joueur (`apps/mobile`)

Application **joueur** de TeamSlot en React Native avec **Expo** et **expo-router** (ADR-020, SCRUM-163).
Ce dossier contient pour l'instant le **squelette**, la **configuration de la passerelle**, le **client d'API**
`@teamslot/shared` et les **composants du thème** « Terrain de nuit », montrés sur un écran provisoire.
Les écrans joueur et la CI mobile arrivent dans les étapes suivantes.

## Prérequis

- Node.js 22 (comme la CI des fronts web).
- Un téléphone Android avec l'application **Expo Go** (gratuite, Play Store), sur le même Wi-Fi que le PC.

## Adresse de la passerelle

L'application lit `EXPO_PUBLIC_API_URL` dans `.env.local` (ignoré par git). Copier `.env.example` en `.env.local`,
puis mettre l'IP du PC sur le Wi-Fi et le port de la passerelle de `deploy/docker-compose.yml` (8080).
`https` est obligatoire, sauf pour une adresse locale (localhost, 127.x, 10.x, 172.16-31.x, 192.168.x) : sinon,
l'application affiche une erreur de configuration au démarrage. **L'adresse du staging ne va jamais dans le dépôt.**

Si le téléphone n'arrive pas à joindre Metro (« Failed to download remote update ») : vérifier que le pare-feu Windows
autorise le port 8081 sur le profil **Privé**, et forcer l'adresse du PC avec
`REACT_NATIVE_PACKAGER_HOSTNAME=192.168.x.x npx expo start` (adresse affichée par `ipconfig`).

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
| `src/config.ts` | adresse de la passerelle et règle https |
| `src/api.ts` | client typé `@teamslot/shared` (même client que le web), jeton d'accès en en-tête |
| `src/auth/session.ts` | session en mémoire (le jeton de rafraîchissement ira dans expo-secure-store) |
| `src/theme/jetons.ts` | couleurs, polices, rayons et hauteurs ; seul fichier avec des valeurs hexadécimales |
| `src/ui/` | composants du thème : `Texte`, `Titre`, `Bouton`, `Champ`, `Alerte`, `EnTetePage`, `Chargement` |
| `metro.config.js` | permet à Metro de lire `frontend/packages/shared` (hors du dossier de l'app) |
| `tests/` | tests (jest-expo + Testing Library), hors de `app/` pour ne pas devenir des routes |
| `app.config.ts` | nom, identifiants, réglages Android (`allowBackup: false`, aucune permission) |
| `assets/` | icône et écran de démarrage (ballon dessiné par l'équipe, script Pillow, sans métadonnées) |

## Sécurité

- Jamais d'adresse de serveur dans le dépôt : elle vient de `.env.local`, ignoré par git.
- Polices Manrope et DM Sans embarquées (`@expo-google-fonts`, licence OFL) : rien n'est chargé depuis un autre site.
- `android/` et `ios/` sont générés par `expo prebuild` et ignorés par git.
- Le keystore de signature Android (`*.keystore`, `*.jks`) n'entre jamais dans le dépôt ni dans une conversation.
