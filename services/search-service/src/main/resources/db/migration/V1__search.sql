CREATE TABLE search_venue (
  venue_id uuid PRIMARY KEY,
  name text NOT NULL,
  latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
  price_amount bigint NOT NULL CHECK(price_amount >= 0),
  currency char(3) NOT NULL,
  on_site boolean NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX search_venue_latitude ON search_venue(latitude);
CREATE TABLE search_match (
  match_id uuid PRIMARY KEY,
  revision bigint NOT NULL,
  available boolean NOT NULL,
  venue_id uuid,
  starts_at timestamptz,
  open_spots integer NOT NULL,
  max_players integer NOT NULL,
  CHECK(NOT available OR (venue_id IS NOT NULL AND starts_at IS NOT NULL AND open_spots > 0 AND max_players >= 2))
);
CREATE INDEX search_match_open ON search_match(starts_at,venue_id) WHERE available;
