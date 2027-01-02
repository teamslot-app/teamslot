package ma.teamslot.identity.application;

import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

import ma.teamslot.identity.adapter.out.persistence.PhotoRepository;
import ma.teamslot.identity.adapter.out.persistence.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Photo de profil. On ne modifie que SA photo (claim sub) ; tout utilisateur connecté voit celle des autres. */
@Service
public class PhotoProfilService {

    static final int TAILLE_MAXIMUM = 1024 * 1024;
    /** 4 caractères Base64 pour 3 octets. */
    static final int BASE64_MAXIMUM = (TAILLE_MAXIMUM + 2) / 3 * 4;

    private final PhotoRepository photos;
    private final UserRepository users;

    public PhotoProfilService(PhotoRepository photos, UserRepository users) {
        this.photos = photos;
        this.users = users;
    }

    @Transactional
    public void enregistrer(UUID moi, String base64) {
        if (base64.length() > BASE64_MAXIMUM) {
            throw new AuthErrors.InvalidProfile("La photo est trop lourde (1 Mo au plus).");
        }
        byte[] contenu;
        try {
            contenu = Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException e) {
            throw new AuthErrors.InvalidProfile("Cette photo est illisible. Choisis une image JPEG ou PNG.");
        }
        byte[] jpeg = RecadragePhoto.recadrer(contenu);
        if (!users.existsById(moi)) {
            throw new AuthErrors.AccountNotFound();
        }
        photos.enregistrer(moi, jpeg);
    }

    @Transactional
    public void supprimer(UUID moi) {
        photos.supprimer(moi);
    }

    /** Base64 du JPEG, vide si le joueur n'a pas de photo ou n'existe pas (même réponse : 404). */
    @Transactional(readOnly = true)
    public Optional<String> lire(UUID joueur) {
        return photos.lire(joueur).map(Base64.getEncoder()::encodeToString);
    }
}
