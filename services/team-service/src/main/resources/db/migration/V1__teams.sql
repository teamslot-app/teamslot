CREATE TABLE team (
    id uuid PRIMARY KEY,
    name varchar(60) NOT NULL,
    bio varchar(280),
    city varchar(60),
    created_by uuid NOT NULL,
    status varchar(8) NOT NULL CHECK (status IN ('ACTIVE', 'ARCHIVED'))
);
CREATE TABLE team_member (
    id uuid PRIMARY KEY,
    team_id uuid NOT NULL REFERENCES team(id),
    user_id uuid NOT NULL,
    role varchar(12) NOT NULL CHECK (role IN ('CAPTAIN', 'VICE_CAPTAIN', 'MEMBER')),
    joined_at timestamptz NOT NULL,
    left_at timestamptz
);
CREATE UNIQUE INDEX team_member_active ON team_member(team_id, user_id) WHERE left_at IS NULL;
CREATE UNIQUE INDEX team_captain_active ON team_member(team_id) WHERE left_at IS NULL AND role = 'CAPTAIN';
CREATE TABLE team_invitation (
    id uuid PRIMARY KEY,
    team_id uuid NOT NULL REFERENCES team(id),
    user_id uuid NOT NULL,
    type varchar(12) NOT NULL CHECK (type IN ('INVITATION', 'JOIN_REQUEST')),
    status varchar(8) NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED')),
    expires_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX team_invitation_pending ON team_invitation(team_id, user_id) WHERE status = 'PENDING';
