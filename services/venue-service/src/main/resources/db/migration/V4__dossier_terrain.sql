-- SCRUM-144 : dossier de terrain, la demande d'un propriétaire pour devenir gérant (décision du 13/11).
-- Le dossier est une table à part : la ligne venue n'est créée qu'à la validation par un admin (SCRUM-137),
-- donc GET /api/v1/venues ne montre jamais un terrain non validé.
-- Les règles sont dans DossierTerrainService ; ces contraintes sont le dernier filet si le code se trompe.

CREATE TABLE venue_application (
    id UUID PRIMARY KEY,
    owner_id UUID NOT NULL,
    status TEXT NOT NULL DEFAULT 'BROUILLON',
    name TEXT,
    description TEXT,
    equipment JSONB NOT NULL DEFAULT '[]'::jsonb,
    address TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    price_per_hour_cents BIGINT,
    currency CHAR(3),
    accepts_on_site_payment BOOLEAN NOT NULL DEFAULT FALSE,
    refusal_reason TEXT,
    patente_key TEXT,
    patente_content_type TEXT,
    patente_size_bytes BIGINT,
    patente_uploaded_at TIMESTAMPTZ,
    venue_id UUID REFERENCES venue(id),
    submitted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Un seul dossier par propriétaire (un terrain par propriétaire).
    CONSTRAINT uq_venue_application_owner UNIQUE (owner_id),
    CONSTRAINT ck_venue_application_status
        CHECK (status IN ('BROUILLON', 'EN_ATTENTE', 'VALIDE', 'REFUSE')),
    -- Mêmes limites que le contrat venue.yaml.
    CONSTRAINT ck_venue_application_name CHECK (char_length(name) BETWEEN 1 AND 120),
    CONSTRAINT ck_venue_application_description CHECK (char_length(description) <= 2000),
    CONSTRAINT ck_venue_application_address CHECK (char_length(address) <= 255),
    CONSTRAINT ck_venue_application_equipment CHECK (jsonb_typeof(equipment) = 'array'),
    CONSTRAINT ck_venue_application_latitude CHECK (latitude BETWEEN -90 AND 90),
    CONSTRAINT ck_venue_application_longitude CHECK (longitude BETWEEN -180 AND 180),
    -- Une position, c'est les deux coordonnées ou aucune.
    CONSTRAINT ck_venue_application_position CHECK ((latitude IS NULL) = (longitude IS NULL)),
    CONSTRAINT ck_venue_application_price
        CHECK (price_per_hour_cents >= 0 AND (price_per_hour_cents IS NULL) = (currency IS NULL)),
    -- Patente : clé de l'objet, type et taille vont ensemble ; 5 Mo au plus.
    CONSTRAINT ck_venue_application_patente CHECK (
        (patente_key IS NULL AND patente_content_type IS NULL
            AND patente_size_bytes IS NULL AND patente_uploaded_at IS NULL)
        OR (patente_key IS NOT NULL
            AND patente_content_type IN ('application/pdf', 'image/jpeg', 'image/png')
            AND patente_size_bytes BETWEEN 1 AND 5242880
            AND patente_uploaded_at IS NOT NULL)),
    -- Un dossier envoyé a une date d'envoi et sa patente.
    CONSTRAINT ck_venue_application_submitted CHECK (
        status = 'BROUILLON' OR (submitted_at IS NOT NULL AND patente_key IS NOT NULL)),
    -- Motif du refus seulement pour un dossier refusé, et obligatoire dans ce cas.
    CONSTRAINT ck_venue_application_refusal CHECK ((status = 'REFUSE') = (refusal_reason IS NOT NULL)),
    -- Terrain créé seulement pour un dossier validé, et obligatoire dans ce cas.
    CONSTRAINT ck_venue_application_venue CHECK ((status = 'VALIDE') = (venue_id IS NOT NULL))
);

-- La file des dossiers à traiter par l'admin (SCRUM-137).
CREATE INDEX ix_venue_application_status ON venue_application (status, submitted_at);

CREATE TABLE venue_application_photo (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL REFERENCES venue_application(id) ON DELETE CASCADE,
    object_key TEXT NOT NULL,
    content_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL,
    position INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_venue_application_photo_key UNIQUE (object_key),
    CONSTRAINT uq_venue_application_photo_position UNIQUE (application_id, position),
    CONSTRAINT ck_venue_application_photo_type
        CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    CONSTRAINT ck_venue_application_photo_size CHECK (size_bytes BETWEEN 1 AND 5242880),
    -- 6 photos au plus : positions 0 à 5 (le service vérifie aussi le nombre, pour répondre 400).
    CONSTRAINT ck_venue_application_photo_position CHECK (position BETWEEN 0 AND 5)
);
