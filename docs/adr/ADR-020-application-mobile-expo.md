# ADR-020 — Application mobile joueur en React Native (Expo)

Statut : proposé (Sprint 4, SCRUM-163)  
Remplace : —  
Complète : ADR-009 (troisième temps du mobile)

## Contexte
L'ADR-009 prévoit le mobile en trois temps : application web, puis PWA installable, puis React Native (Expo) avec le code commun dans `frontend/packages/shared`. La plateforme joueur web (`frontend/apps/teamslot`) est en place ; l'étape PWA n'a pas été faite.

Le client API `@teamslot/shared` est généré depuis `docs/api` (openapi-typescript + openapi-fetch). Il ne dépend que de `fetch` : il fonctionne tel quel en React Native.

Les joueurs réservent surtout depuis leur téléphone. Une application native permet de garder la session ouverte de façon sûre (coffre chiffré du système) et de préparer la suite (notifications push, localisation).

Contraintes : budget zéro (ni compte Apple Developer payant, ni offre EAS payante), dépôt public (aucun secret, aucune adresse du staging), même backend que le web, sans modifier la passerelle.

## Décision
Créer `frontend/apps/mobile`, une application **joueur uniquement**.

| Besoin | Choix |
|---|---|
| Framework | Expo (dernier SDK stable) + React Native + TypeScript |
| Navigation | expo-router (routes par fichiers, calquées sur `App.tsx` du web) |
| Appels API | `@teamslot/shared` (`createApi`), même client typé que le web |
| Données serveur | TanStack Query (déjà prévu par l'ADR-009) |
| Polices | `@expo-google-fonts/manrope` et `@expo-google-fonts/dm-sans` (licence OFL) |
| Tests | jest-expo + @testing-library/react-native |
| Distribution | APK Android de démo construit en CI (`expo prebuild` + Gradle), signé avec un keystore gardé en secret d'environnement GitHub ; pas de store |

**Périmètre v1** : écrans joueur du web (accueil, connexion, inscription, vérification de l'e-mail, terrains, créneaux, réservation, mes matchs, matchs ouverts, détail d'un match et paiement, notifications, profil). Pas d'écran gérant ni administrateur, aucun écran sur les contrats non implémentés (équipes, chat, statistiques, recherche par geohash, défis, score, vote MVP).

**Calendrier** : pendant le gel du code avant la soutenance, seuls l'ADR, le squelette `frontend/apps/mobile` et sa configuration (passerelle, client API, thème) sont faits ; aucun fichier du web n'est modifié. Les écrans, le déplacement du code commun dans `@teamslot/shared` et la CI mobile viennent après la soutenance.

**Stockage des jetons** :
- jeton d'accès (15 min) : en mémoire seulement, comme le web ;
- jeton de rafraîchissement (30 jours) : `expo-secure-store` (Keystore Android, Keychain iOS) avec `WHEN_UNLOCKED_THIS_DEVICE_ONLY` ;
- jamais `AsyncStorage`, jamais un fichier, jamais dans les journaux ;
- à la déconnexion : entrée SecureStore supprimée et mémoire vidée.

**Réseau** : adresse de la passerelle lue dans `EXPO_PUBLIC_API_URL` (fichier `.env.local` ignoré par git). `https` obligatoire hors IP locale de développement ; l'application refuse de démarrer sinon.

**Android** : `allowBackup: false`, trafic en clair interdit hors build de développement, permissions minimales (localisation demandée seulement à l'usage), pas de `WebView` qui charge du contenu distant.

**Code commun** : les fonctions pures du web joueur (téléphone, pays, mot de passe, format des dates, lecture du rôle du jeton, messages des Problem Details) et la logique de rafraîchissement passent dans `@teamslot/shared`, avec leurs tests, pour que le web et le mobile se comportent de la même façon.

## Conséquences
+ Le même client typé et la même logique de session servent au web et au mobile : un changement de contrat casse les deux à la compilation.
+ Le jeton de rafraîchissement est rangé dans le coffre chiffré du téléphone : le joueur reste connecté sans que le jeton soit lisible par une autre application.
+ CORS ne s'applique pas aux applications natives : la passerelle n'est pas modifiée, la sécurité repose sur le JWT (ADR-013).
+ Une CI dédiée (lint, tests, SonarCloud, Trivy, MobSF sur l'APK, SBOM) étend la chaîne DevSecOps au mobile.
- Nouvelle pile à apprendre (React Native, Expo, Metro).
- Pas d'iOS sur appareil réel : sans compte Apple payant, iOS reste limité à Expo Go et au simulateur.
- Sur un téléphone rooté, le Keystore reste la meilleure protection disponible mais n'est pas absolue ; la durée de 30 jours du jeton de rafraîchissement est celle du serveur.
- Le keystore de signature Android est un nouveau secret à protéger (créé et gardé par l'équipe, jamais dans le dépôt).
- Le staging n'est joignable que par Tailscale : le téléphone de démo doit être ajouté au réseau Tailscale.

## Alternatives écartées
- **PWA seule** : pas de coffre chiffré pour le jeton de rafraîchissement (stockage du navigateur interdit par notre garde-fou), donc reconnexion à chaque ouverture ; installation moins naturelle sur Android.
- **Flutter** : langage Dart, hors de la pile partagée ; le client `@teamslot/shared` et la logique commune ne seraient pas réutilisables.
- **React Native sans Expo** : demande Android Studio et Xcode au quotidien, sans gain pour notre périmètre.
- **EAS Build** comme chaîne principale : quota gratuit limité et compte Expo à gérer ; gardé en option.
- **`AsyncStorage`** pour le jeton de rafraîchissement : stockage non chiffré.
