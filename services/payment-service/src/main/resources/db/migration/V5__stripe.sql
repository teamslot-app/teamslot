-- Paiement en ligne réel par Stripe Checkout (mode test) : session ouverte pour un match, et paiement Stripe
-- (payment_intent) une fois réglé, pour le remboursement. Aucune donnée de carte : Stripe les garde.
CREATE TABLE stripe_checkouts (
    match_id          UUID        PRIMARY KEY,
    session_id        TEXT        NOT NULL UNIQUE,
    payment_intent_id TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
