-- SCRUM-169 : compteurs par équipe, depuis match.result_confirmed d'un match entre équipes (teamA, teamB).
-- Comptés une seule fois par match grâce à review_counted (nature PLAYED), comme les joueurs.
CREATE TABLE team_stats (
  team_id uuid PRIMARY KEY,
  matches_played integer NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  draws integer NOT NULL DEFAULT 0 CHECK (draws >= 0),
  losses integer NOT NULL DEFAULT 0 CHECK (losses >= 0),
  goals_for integer NOT NULL DEFAULT 0 CHECK (goals_for >= 0),
  goals_against integer NOT NULL DEFAULT 0 CHECK (goals_against >= 0),
  updated_at timestamptz NOT NULL
);
