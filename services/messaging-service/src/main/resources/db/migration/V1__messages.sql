CREATE TABLE conversation (
    match_id uuid PRIMARY KEY,
    last_activity timestamptz NOT NULL
);
CREATE TABLE chat_member (
    match_id uuid NOT NULL REFERENCES conversation(match_id),
    user_id uuid NOT NULL,
    last_read bigint NOT NULL DEFAULT 0,
    PRIMARY KEY(match_id,user_id)
);
CREATE INDEX chat_member_user ON chat_member(user_id,match_id);
CREATE TABLE chat_message (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id uuid UNIQUE NOT NULL,
    client_message_id uuid NOT NULL,
    match_id uuid NOT NULL REFERENCES conversation(match_id),
    sender_id uuid NOT NULL,
    content varchar(2000) NOT NULL CHECK (length(btrim(content))>0),
    sent_at timestamptz NOT NULL,
    UNIQUE(sender_id,client_message_id)
);
CREATE INDEX chat_message_match_seq ON chat_message(match_id,seq);
CREATE INDEX chat_message_sender_time ON chat_message(sender_id,sent_at);
