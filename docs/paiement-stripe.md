# Paiement en ligne avec Stripe (mode test)

Le bouton « Payer en ligne » ouvre une vraie page de paiement **Stripe Checkout** en mode test. Aucune donnée de
carte ne passe par TeamSlot : la carte est saisie chez Stripe. Sans clé Stripe, l'application garde le paiement
simulé (comportement d'avant).

## Comment ça marche

1. Le payeur clique « Payer en ligne » : le web appelle `POST /api/v1/payments/{matchId}/checkout`.
2. payment-service crée une session Checkout chez Stripe (montant recalculé par le serveur, clé d'idempotence = id
   du paiement) et renvoie son adresse. Le navigateur part sur la page Stripe.
3. Après le paiement, Stripe renvoie le navigateur sur `/matchs/{matchId}?paiement=ok` (ou `?paiement=annule`).
   **Ce retour ne confirme rien** : la page affiche « confirmation en cours » et se recharge.
4. Stripe appelle le webhook `POST /api/v1/payments/webhooks/stripe`. payment-service vérifie la signature
   `Stripe-Signature` (HMAC-SHA256, 5 minutes de tolérance), le montant et la devise, puis passe le paiement en
   `COMPLETED` et publie `payment.completed` (une seule fois, même si Stripe renvoie l'événement).
5. Si le match est annulé après un paiement Stripe, `match.cancelled` déclenche un remboursement chez Stripe
   (`POST /v1/refunds`, idempotent) puis le paiement passe en `REFUNDED`.

Garde-fous : seules les clés `sk_test_` ou `rk_test_` sont acceptées (une clé live empêche le démarrage) ; quand
Stripe est configuré, l'ancien paiement simulé `/online` répond 409 `checkout-required`.

## Mise en route en local

1. Créer un compte sur <https://dashboard.stripe.com>, rester en **mode test** (interrupteur « Test mode »).
2. Developers → API keys : copier la **Secret key** `sk_test_…`.
3. Installer la CLI Stripe (<https://docs.stripe.com/stripe-cli>) puis `stripe login`.
4. Lancer le relais du webhook vers la passerelle :

   ```bash
   stripe listen --forward-to localhost:8080/api/v1/payments/webhooks/stripe
   ```

   La commande affiche un secret `whsec_…`.
5. Dans `deploy/.env` (jamais committé) :

   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   FRONT_URL=http://localhost:3000
   ```

6. `docker compose -f deploy/docker-compose.yml up -d --build payment-service`.
7. Réserver un créneau, cliquer « Payer en ligne », payer avec la carte de test `4242 4242 4242 4242`, une date
   future et n'importe quel CVC. Le match passe en « Confirmé » quelques secondes après le retour.

Cartes utiles : `4000 0000 0000 9995` (refusée, fonds insuffisants), `4000 0025 0000 3155` (3-D Secure).

## En cluster ou sur le serveur de démo

Mettre `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` dans un secret (jamais dans le dépôt), `FRONT_URL` sur
l'adresse publique du web, et déclarer dans le tableau de bord Stripe (Developers → Webhooks) un endpoint
`https://<adresse publique>/api/v1/payments/webhooks/stripe` pour les événements `checkout.session.completed` et
`checkout.session.async_payment_succeeded`. Le secret de signature de cet endpoint remplace celui de `stripe listen`.
