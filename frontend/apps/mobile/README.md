# Application mobile joueur (`apps/mobile`)

Application **joueur** de TeamSlot en React Native avec **Expo** et **expo-router** (ADR-020, SCRUM-163).
Ce dossier contient le **squelette**, la **configuration de la passerelle**, le **client d'API** `@teamslot/shared`,
les **composants du thème** « Terrain de nuit » et tous les écrans du joueur : authentification, terrains, recherche à
proximité, réservation, matchs, répartition des équipes, après-match, paiement, discussions, équipes, notifications et
profil avec statistiques.

Les discussions, la recherche et les équipes demandent les profils docker-compose `chat`, `search` et `teams`. Si le
serveur visé ne les a pas, masquer ces écrans dans `.env.local` (voir `.env.example` et `src/fonctions.ts`). Différences
avec le web : pas de carte dans la recherche, et les discussions se relisent toutes les 5 secondes (pas de WebSocket,
donc ni « Lu » ni « Un joueur écrit… »).

Les fichiers `src/telephone.ts`, `src/motDePasse.ts`, `src/pays.ts` et `src/auth/actions.ts` sont des **copies**
de la plateforme joueur web (gel du code avant la soutenance) : à déplacer dans `@teamslot/shared` ensuite.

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

## Essayer l'authentification contre le backend local

1. `cd deploy && docker compose up -d --build` (voir le README racine), puis autoriser le port 8080 sur le profil
   Privé du pare-feu Windows.
2. `.env.local` : `EXPO_PUBLIC_API_URL=http://` + IP du PC + `:8080`.
3. S'inscrire dans l'app, lire le code dans Mailpit (`http://localhost:8025` sur le PC), se connecter, fermer et
   rouvrir l'app : la session est restaurée.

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
| `app/connexion.tsx`, `inscription.tsx`, `verification.tsx` | écrans d'authentification, mêmes textes et messages que le web |
| `app/(connecte)/` | écrans réservés aux joueurs connectés (redirection vers la connexion sinon) |
| `src/auth/session.ts` | jeton d'accès en mémoire, jeton de rafraîchissement dans le coffre du téléphone (expo-secure-store) |
| `src/auth/actions.ts` | appels connexion, inscription, code e-mail, et traduction des erreurs du serveur |
| `__mocks__/expo-secure-store.ts` | faux coffre en mémoire pour les tests |
| `src/theme/jetons.ts` | couleurs, polices, rayons et hauteurs ; seul fichier avec des valeurs hexadécimales |
| `src/ui/` | composants du thème : `Texte`, `Titre`, `Bouton`, `Champ`, `Alerte`, `EnTetePage`, `Chargement` |
| `metro.config.js` | permet à Metro de lire `frontend/packages/shared` (hors du dossier de l'app) |
| `tests/` | tests (jest-expo + Testing Library), hors de `app/` pour ne pas devenir des routes |
| `app.config.ts` | nom, identifiants, réglages Android (`allowBackup: false`, localisation seulement à l'appui sur « Autour de moi ») |
| `assets/` | icône et écran de démarrage (ballon dessiné par l'équipe, script Pillow, sans métadonnées) |

## Sécurité

- Jamais d'adresse de serveur dans le dépôt : elle vient de `.env.local`, ignoré par git.
- Position : demandée seulement à l'appui sur « Autour de moi », arrondie à environ 100 m avant l'envoi, jamais gardée.
- Photo de profil : choisie avec le sélecteur du système (aucune permission d'accès aux photos), recadrée et réduite
  avant l'envoi ; la position GPS du fichier d'origine ne part pas.
- Jeton d'accès en mémoire seulement ; jeton de rafraîchissement dans le Keystore Android / Keychain iOS
  (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), effacé à la déconnexion ou s'il est refusé. Jamais AsyncStorage.
- Sur 401 : un seul rafraîchissement partagé, la requête est rejouée une fois ; s'il échoue, la session est fermée.
- L'e-mail passé de l'inscription à la vérification reste en mémoire, jamais dans les paramètres de navigation.
- Polices Manrope et DM Sans embarquées (`@expo-google-fonts`, licence OFL) : rien n'est chargé depuis un autre site.
- `android/` et `ios/` sont générés par `expo prebuild` et ignorés par git.
- Le keystore de signature Android (`*.keystore`, `*.jks`) n'entre jamais dans le dépôt ni dans une conversation.
