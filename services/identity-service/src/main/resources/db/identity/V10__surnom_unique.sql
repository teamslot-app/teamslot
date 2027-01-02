-- Un surnom appartient à un seul compte. La collation de la colonne ignore la casse et les accents :
-- « laila », « Laila » et « Laïla » sont le même surnom.
-- Doublons existants : le compte le plus ancien garde le sien, les autres reçoivent une fin tirée de leur identifiant
-- (« Sara 3f9a1c »), à changer dans le profil. 33 + 1 + 6 = 40 caractères, la taille de la colonne.
UPDATE app_user u
JOIN (SELECT id, ROW_NUMBER() OVER (PARTITION BY display_name ORDER BY created_at, id) AS rang FROM app_user) d
  ON d.id = u.id
SET u.display_name = CONCAT(TRIM(LEFT(u.display_name, 33)), ' ', LOWER(LEFT(HEX(u.id), 6)))
WHERE d.rang > 1;

-- L'index unique sert aussi à la recherche par début de surnom (V7).
DROP INDEX idx_app_user_display_name ON app_user;
CREATE UNIQUE INDEX uk_app_user_display_name ON app_user (display_name);
