# Plateforme propriétaire TeamSlot (`apps/gerant`)

Décision d'équipe du 13/11 : **deux fronts**, sur **le même backend et les mêmes comptes**.

| | Plateforme joueur | Plateforme propriétaire |
|---|---|---|
| Dossier | `apps/teamslot` | `apps/gerant` (ici) |
| Port en local | 5174 | 5175 |
| Inscription | compte simple | compte simple ; le propriétaire inscrit ensuite son terrain depuis son espace |

Décision du 13/11 : **le dossier du terrain est la demande**. Après l'inscription, le propriétaire arrive sur
« Inscris ton terrain » : il y envoie le dossier (SCRUM-146, voir plus bas). Un
administrateur le valide, et c'est seulement alors que le compte reçoit le rôle `VENUE_MANAGER`. Le rôle n'est
**jamais** donné à l'inscription ; tant que le jeton ne le porte pas, l'espace gérant reste fermé, et le serveur
refuse de toute façon les routes gérant (403).

Mêmes règles de sécurité que la plateforme joueur : jetons en mémoire seulement, rien chargé depuis un autre site
(CSP `default-src 'self'`), test `gardeFou.test.ts`. **Une seule exception**, les tuiles de la carte du dossier
(voir ci-dessous).

Les composants communs (formulaire, téléphone avec drapeau, règles du mot de passe…) sont **copiés** depuis
`apps/teamslot` pour l'instant : ils passeront dans un paquet partagé (SCRUM-143). Le déploiement (CI, image, Ingress,
scan ZAP) est SCRUM-142 ; les écrans de l'espace gérant, SCRUM-141.

## Lancer

```bash
cd frontend/packages/shared && npm ci     # client d'API généré, une seule fois
cd ../../apps/gerant
npm ci
npm run dev        # http://localhost:5175 (backend : docker compose dans deploy/, passerelle sur 8080)
npm test
npm run lint
npm run build
```

## Thème et ressources

Depuis la refonte du 12/12, le gérant a **le même thème que la plateforme joueur** (« Terrain de nuit » : nuit et
citron, Manrope et DM Sans) et le même ballon dans le logo ; le badge « Gérant » distingue les deux sites. Le fond
animé (`src/ui/FondVivant.tsx`, projecteur qui suit le curseur) est une copie de celui du joueur.

| Fichier | Origine | Licence |
|---|---|---|
| `public/connexion/terrains-nuit.webp` | même fichier que `apps/teamslot/public/connexion/terrains-nuit.webp` : photo d'Aya El Ouarzazi (membre de l'équipe), publiée sous CC0 ; WebP sans métadonnées | CC0 |

L'ancienne `public/affiche.webp` est retirée : ce README la disait identique à la photo du joueur, ce qui était faux
(fichier différent, origine non documentée), et le dépôt est public.

## Le dossier du terrain (SCRUM-146)

Page `/inscrire-mon-terrain` (`src/pages/InscrireMonTerrain.tsx`, `src/dossier/`), contre le contrat
`docs/api/venue.yaml` (routes `/api/v1/venue-applications/me`, SCRUM-144) :

1. **Le terrain** : nom, description, prix d'une heure (saisi en dirhams, envoyé en centimes), paiement sur place,
   équipements en option ;
2. **La localisation** : adresse, puis un clic sur la carte (ou latitude / longitude au clavier) ;
3. **Les photos** : 1 à 6, choisies ou prises avec l'appareil du téléphone, aperçu local ;
4. **La patente** : PDF, JPEG ou PNG ;
5. **Récapitulatif** et envoi.

- Le brouillon est enregistré **sur le serveur** à chaque « Enregistrer et continuer » (`PUT /me`), jamais dans le
  navigateur. Un brouillon repris s'ouvre à la première étape incomplète.
- Les vérifications du front (type, 5 Mo, 6 photos) aident l'utilisateur ; **c'est venue-service qui juge** : il lit
  le vrai type dans les premiers octets et efface les métadonnées EXIF (dont la position GPS) avant le stockage.
- États affichés : en attente, refusé (avec le motif ; on corrige puis on renvoie), validé (l'espace gérant s'ouvre au
  renouvellement du jeton, 15 minutes au plus, ou tout de suite après une reconnexion).

### Carte OpenStreetMap : l'exception à la CSP

Décision d'Aya (7/12) : une vraie carte plutôt que des coordonnées seules. `src/dossier/CarteOsm.tsx` l'affiche
**sans bibliothèque** (tuiles de 256 px placées par des variables CSS, projection dans `projection.ts`).

| Réglage | Pourquoi |
|---|---|
| CSP de `apps/gerant` : `img-src 'self' data: blob: https://tile.openstreetmap.org` | Tuiles OSM et aperçu local des photos (`blob:`). Scripts, styles et appels d'API restent en `'self'`. |
| `crossorigin="anonymous"` sur les tuiles | `Cross-Origin-Embedder-Policy: require-corp` n'accepte une image d'un autre site que si elle est chargée en CORS ; OSM répond avec `Access-Control-Allow-Origin`. |
| `referrerpolicy="strict-origin"` sur les tuiles seulement | La règle d'usage des tuiles OSM demande d'identifier le site par le Referer ; on n'envoie que l'origine, jamais le chemin. Le reste de l'application garde `Referrer-Policy: no-referrer`. |
| Attribution « © les contributeurs d'OpenStreetMap » toujours visible | Obligatoire (licence ODbL des données OSM). |
| `gardeFou.test.ts` | Les adresses OSM ne sont permises que dans `CarteOsm.tsx`. |

Les serveurs de tuiles d'OSM sont gratuits mais sans garantie : usage modéré seulement (une démo, pas un trafic de
production). Si un jour la carte doit tenir une vraie charge, il faudra un fournisseur de tuiles dédié.
