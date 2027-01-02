-- Photo de profil : JPEG de 256 x 256 pixels (quelques dizaines de Ko), dans sa propre table pour que la lecture
-- d'un compte ne charge jamais l'image. Assez petit pour MySQL : pas de stockage objet à ouvrir pour identity.
CREATE TABLE user_photo (
    user_id    BINARY(16)  NOT NULL PRIMARY KEY,
    content    MEDIUMBLOB  NOT NULL,
    updated_at DATETIME(6) NOT NULL,  -- UTC
    CONSTRAINT fk_user_photo_user FOREIGN KEY (user_id) REFERENCES app_user (id) ON DELETE CASCADE
) ENGINE=InnoDB;
