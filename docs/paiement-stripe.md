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

## Sans webhook : le service interroge Stripe

Un staging privé (Tailscale) n'est pas joignable par Stripe, donc son webhook n'arrive jamais. payment-service lit
alors lui-même les sessions ouvertes (`GET /v1/checkout/sessions/{id}`) : toutes les 4 secondes au début, puis de moins
en moins souvent, pendant 25 h. La confirmation est la même que celle du webhook (montant et devise vérifiés, une
seule fois même si les deux arrivent). En local, `stripe listen` et `STRIPE_WEBHOOK_SECRET` deviennent facultatifs.

## Sur le staging

Sans le secret `stripe`, le paiement en ligne reste simulé. Pour l'activer :

1. Dans le tableau de bord Stripe, en **mode test** : Developers → API keys, copier la clé secrète `sk_test_…`. Ne
   l'envoyer à personne, ni dans un message, ni dans Jira.
2. Depuis la racine du dépôt, avec le certificat **public** du cluster :
   `bash deploy/k8s/overlays/staging/sceller-stripe.sh ~/pub-cert.pem`. La clé se colle sans s'afficher.
3. Commiter les deux fichiers indiqués, ouvrir la PR. Après la fusion, payment-service redémarre seul.
4. Réserver, « Payer en ligne », carte `4242 4242 4242 4242`, date future, CVC quelconque : retour sur le match,
   « Confirmé » quelques secondes après.

Un SealedSecret ne se déchiffre que sur le cluster dont vient le certificat : en refaire un pour AKS.

L'E2E choisit le paiement sur place quand Stripe est actif : la page de Stripe ne se remplit pas depuis un script.

**Désactiver** : retirer `sealed-secrets/stripe.yaml` de l'overlay et changer l'annotation `teamslot.ma/stripe`.

## Sur un serveur public

Même secret, avec en plus `STRIPE_WEBHOOK_SECRET`, et un endpoint déclaré chez Stripe (Developers → Webhooks) :
`https://<adresse publique>/api/v1/payments/webhooks/stripe`, événements `checkout.session.completed` et
`checkout.session.async_payment_succeeded`.
