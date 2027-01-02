-- SCRUM-167 : dernière lecture de la session chez Stripe, quand son webhook ne peut pas joindre le service
-- (staging privé). Sert à espacer les lectures ; NULL : jamais lue.
ALTER TABLE stripe_checkouts ADD COLUMN last_checked_at TIMESTAMPTZ;
