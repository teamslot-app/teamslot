# Démo complète de TeamSlot

`demo.mjs` remplit la plateforme locale (docker compose) et teste au passage toutes les fonctionnalités, par l'API,
comme le font le web et le mobile : il affiche une ligne OK ou KO par vérification, puis un bilan.

Ce qu'il fait, avec 16 joueurs de démo (Laila, Sara, Amira, Aya, Youssef, Karim, Mehdi, Omar, Salma, Hamza, Nadia,
Rayan, Ilyas, Imane, Anas, Zineb) :

1. Inscription ou connexion des 16 comptes ; recherche d'un joueur par surnom ; freinage des connexions (SCRUM-67).
2. Deux équipes : « Les Lions de l'Atlas » (capitaine Laila) et « Étoiles de Guéliz » (capitaine Sara), avec
   10 invitations acceptées et une refusée (Zineb) ; un simple membre ne peut pas inviter.
3. Terrains de démo, créneaux, recherche des terrains autour de Guéliz.
4. Match entre amis : Laila réserve, ajoute 4 amis et un invité sans compte, paie, ouvre 3 places ; Anas, Ilyas et
   Zineb demandent à venir, Laila en accepte deux ; répartition aléatoire en deux équipes.
5. Discussion du match (trois messages) ; un joueur hors du match ne la lit pas.
6. Défi entre équipes : les Lions publient un défi public, Sara le relève avec les Étoiles.
7. Match joué en direct : Lions contre Étoiles sur un créneau qui commence 100 s plus tard ; le score est refusé
   avant le coup d'envoi, Nadia est signalée absente, les deux capitaines saisissent 3-2 (score validé), 6 joueurs
   votent pour le joueur du match.
8. Statistiques : joueurs (matchs, victoires, absences) et bilan des équipes (victoire des Lions, défaite des Étoiles).
9. Notifications (demande acceptée, match confirmé…).
10. Annulation d'un match : le créneau est libéré (et le paiement en ligne remboursé quand il est simulé).

## Lancer la démo

Il faut Node 18 ou plus (celui du front suffit) et la pile complète :

```bash
cd deploy
# dans deploy/.env : COMPOSE_PROFILES=teams,chat,search,review, TEAMS_ENABLED=true, CHAT_ENABLED=true,
# SEARCH_ENABLED=true, et les mots de passe MESSAGING_DB_PASSWORD, SEARCH_DB_PASSWORD, REVIEW_DB_PASSWORD remplis
docker compose up -d --build
node demo/demo.mjs
```

Compter environ 6 minutes : 3 pour les connexions (la passerelle n'en accepte que 5 par minute et par adresse,
le script attend quand elle le demande) et 2 avant le coup d'envoi du match en direct.

Les profils absents sont signalés « ignorés » sans échec (discussion, recherche, statistiques).

## Se connecter ensuite

Tous les comptes ont le mot de passe `Terrain-Vert-Demo!` ; numéros `+212600100001` (Laila) à `+212600100016`
(Zineb), dans l'ordre de la liste ci-dessus. Sur le web (http://localhost:3000), saisir par exemple `0600100001`.

- Laila : Mes matchs, Équipes (bilan des Lions), fiche du match joué (score 3-2, vote, absents)
- Sara : Équipes (Étoiles de Guéliz) ; Amira : Profil (statistiques) et Notifications
- Anas : Discussions et Notifications (demande acceptée) ; Nadia : Profil (une absence)

## Bon à savoir

- **Local seulement.** Le match en direct a besoin d'un créneau qui commence dans 2 minutes : le script l'ajoute à
  un terrain de démo par `docker compose exec postgres psql` (il retire d'abord les créneaux de démo libres qui le
  chevauchent, jamais un créneau réservé). Ne jamais le lancer contre le staging ou la production.
- **Rejouable.** Au 2e passage les comptes et les équipes existent déjà : le script s'en sert. Il crée à chaque fois
  de nouveaux matchs. Le match en direct prend un créneau d'une heure sur l'un des 3 terrains de démo : la démo se
  rejoue au plus 3 fois par heure.
- **Stripe.** Si `STRIPE_SECRET_KEY` est rempli, le paiement en ligne passe par la page Stripe, qui se teste dans
  le navigateur : le script choisit alors le paiement sur place.
- Rien n'est affiché de secret : pas de jeton ; le mot de passe affiché est celui de comptes de démo.
