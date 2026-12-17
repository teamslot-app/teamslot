-- SCRUM-166 : victoires (côté qui a marqué le plus de buts ; match nul : personne).
ALTER TABLE player_stats ADD COLUMN wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0);
