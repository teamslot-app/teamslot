# Nouveau front TeamSlot (`apps/teamslot`)

Front repris de zéro, thème **« Terrain de nuit »** (maquette Figma) : fond vert nuit, action en citron vert,
titres couleur papier. L'accueil suit la maquette ; le seul élément 3D est une sphère de particules
(écrite pour TeamSlot), qui suit le défilement de la page. Il est construit **à côté** de `apps/web`, qui reste
le front déployé en staging tant que celui-ci n'a pas toutes les pages. Ensuite, on bascule l'image `web`
sur ce dossier et on supprime `apps/web`.

Stack inchangée : React + TypeScript + Vite, React Router, client d'API généré `@teamslot/shared`
(alias, comme dans `apps/web`). En plus : **Tailwind CSS 4** (jetons du thème dans `src/index.css`), les
polices **Manrope** (titres) et **DM Sans** (texte), auto-hébergées (`@fontsource-variable/…`, licence OFL ;
les mots en italique passent en Georgia, police système), et
**three.js + React Three Fiber** pour la sphère (chargés seulement sur l'accueil) : rien n'est chargé depuis un autre site, ce
qu'exige la CSP de production (`default-src 'self'`).

## Lancer

```bash
cd frontend/apps/teamslot
npm ci
npm run dev        # http://localhost:5174 (apps/web garde le 5173)
npm test
npm run lint
npm run build
```

## Fichiers réels (`public/`)

| Fichier | Origine | Licence |
|---|---|---|
| `connexion/terrains-nuit.webp` | photo de terrains de five de nuit prise par Aya El Ouarzazi (membre de l'équipe), publiée par son autrice sous CC0 ; WebP sans métadonnées | CC0 |

Toutes les ressources sont en CC0 (photo de l'équipe ; la sphère 3D est calculée par le code, sans fichier) : le dépôt est public, aucune image sous licence
restrictive ne doit y entrer (les photos Unsplash de la maquette Figma ne sont pas reprises pour cette raison). Une nouvelle image : vérifier sa licence **avant** le commit.

## L'accueil (`src/pages/Accueil.tsx`, `src/accueil/`)

Les animations s'inspirent du template Ordin (Hyperiux) et le bandeau des villes du « logo cloud » de 21st.dev :
**idées reprises, code écrit pour TeamSlot** (aucun code, texte ou image copié ; pas de framer-motion).

- `accueil.css` : la mise en page de la maquette Figma, uniquement avec les jetons du thème. Le terrain de nuit,
  les vignettes des cartes et la sphère de secours sont dessinés en CSS : aucune photo.
- `SphereParticules.tsx` : environ 1 500 points citron sur une sphère (650 sur téléphone), trois anneaux en orbite,
  une coque de verre et une lueur au centre, dessinés par de petits shaders. Elle suit le défilement (`ETAPES`,
  `ETAPES_TELEPHONE`), reste dans la marge droite pendant le contenu, aspire les étiquettes de « De l'idée au
  match » et éclate puis se reforme à l'appel final. Aucun fichier à télécharger.
- `CoupDEnvoi.tsx` : écran d'ouverture dont le pourcentage suit le vrai chargement de la sphère (code reçu,
  canevas créé, première image) ; 3 s au plus, décoratif et sans clic.
- `morceaux.tsx` / `crochets.ts` : titres révélés mot par mot, étiquettes numérotées, onglets accessibles
  (flèches, Début, Fin), fil de match qui s'écrit, bandeau qui ralentit au survol.
- Sans WebGL ou avec « réduire les animations » (`peutAfficher3D.ts`) : sphère dessinée et fixe, ni three.js ni
  écran d'ouverture.
- Apparitions au défilement : `animation-timeline: view()` (CSS pur), ignorée par les navigateurs qui ne la
  connaissent pas (tout est alors affiché) et avec « réduire les animations ».
- Les cartes de l'accueil sont des **exemples**, signalés comme tels (« Exemple », « Illustration ») : aucune donnée
  inventée n'est présentée comme réelle (ni chiffres, ni avis, ni logos de clients).

## Boutons (`src/index.css`)

- `.bouton-principal` : action principale de la maquette Figma, pastille citron avec une flèche, qui se soulève
  au survol et s'enfonce à l'appui ; léger effet aimant sur ordinateur (`useAimant`, inspiré des Magnetic
  Buttons de Codrops).
- `.lien-secondaire` : action secondaire, un trait citron se trace sous le texte au survol.

## Règles (vérifiées par `src/gardeFou.test.ts`)

- Couleurs : uniquement les jetons du thème (`bg-nuit`, `text-papier`, `bg-citron`…), jamais de `#hex`.
- Pas de `style={…}`, pas de `dangerouslySetInnerHTML`, pas d'URL externe.
- Aucun accès à `localStorage`, `sessionStorage` ou aux cookies : les jetons restent en mémoire.
- Contraste AA (4,5:1) : les valeurs mesurées sont notées à côté des jetons.

## Avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Squelette, thème, accueil public avec la sphère 3D | ✅ |
| 2 | Connexion, inscription, cadre des pages connectées (session reprise de `apps/web`) | ✅ |
| 3 | Terrains, créneaux, réservation | à faire |
| 4 | Page du match, matchs ouverts, demandes | à faire |
| 5 | CI (`teamslot.yml`), image Docker, bascule du staging | à faire |
