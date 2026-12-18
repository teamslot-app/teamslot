-- SCRUM-166 : compteurs par joueur, calculés depuis les événements (aucune donnée personnelle : ni surnom, ni téléphone).
CREATE TABLE player_stats (
  user_id uuid PRIMARY KEY,
  matches_played integer NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  mvp_count integer NOT NULL DEFAULT 0 CHECK (mvp_count >= 0),
  no_show_count integer NOT NULL DEFAULT 0 CHECK (no_show_count >= 0),
  last_no_show_at timestamptz,
  updated_at timestamptz NOT NULL
);
-- Un fait (match joué, MVP, absences) n'est compté qu'une fois par match, même si l'événement est rejoué.
CREATE TABLE review_counted (
  match_id uuid NOT NULL,
  nature text NOT NULL CHECK (nature IN ('PLAYED', 'MVP', 'NO_SHOW')),
  counted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, nature)
);
