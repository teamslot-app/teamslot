-- Mot de passe oublié : même principe que email_verification (V6). Un seul code actif par compte, seule son
-- empreinte BCrypt est gardée ; le code en clair ne circule que dans identity.password_reset_requested.
CREATE TABLE password_reset (
    user_id    BINARY(16)   NOT NULL PRIMARY KEY,
    code_hash  VARCHAR(100) NOT NULL,
    expires_at DATETIME(6)  NOT NULL,  -- UTC
    attempts   INT          NOT NULL DEFAULT 0,
    created_at DATETIME(6)  NOT NULL,  -- UTC
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES app_user (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
