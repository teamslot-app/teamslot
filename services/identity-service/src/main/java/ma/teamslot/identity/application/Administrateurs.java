package ma.teamslot.identity.application;

import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

import ma.teamslot.identity.adapter.out.persistence.UserEntity;
import ma.teamslot.identity.domain.PlatformRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * SCRUM-137 : qui est administrateur. La liste vient de la configuration (TEAMSLOT_ADMIN_EMAILS, adresses
 * séparées par des virgules), jamais d'une route : aucune API ne permet de devenir administrateur.
 *
 * <p>Le rôle ADMIN est calculé à chaque émission de jeton (connexion et renouvellement), sans être écrit
 * en base : retirer une adresse de la liste retire le rôle au plus tard à l'expiration du jeton d'accès
 * (15 minutes). Seule une adresse <b>vérifiée</b> compte : s'inscrire avec l'adresse d'un administrateur
 * ne suffit pas, il faut aussi recevoir le code envoyé à cette adresse.
 */
@Component
public class Administrateurs {

    private static final Logger LOG = LoggerFactory.getLogger(Administrateurs.class);

    private final Set<String> adresses;

    public Administrateurs(@Value("${teamslot.identity.admin-emails:}") String liste) {
        this.adresses = Arrays.stream(liste.split(","))
                .map(adresse -> adresse.strip().toLowerCase(Locale.ROOT))
                .filter(adresse -> !adresse.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
        // Le nombre seulement : les adresses sont des données personnelles, elles ne vont pas dans les logs.
        LOG.info("{} adresse(s) d'administrateur configurée(s)", adresses.size());
    }

    public boolean estAdministrateur(UserEntity user) {
        return user.getEmail() != null
                && user.isEmailVerified()
                && adresses.contains(user.getEmail().toLowerCase(Locale.ROOT));
    }

    /** Le rôle mis dans le jeton : ADMIN pour une adresse de la liste, sinon le rôle enregistré. */
    public PlatformRole roleEffectif(UserEntity user) {
        return estAdministrateur(user) ? PlatformRole.ADMIN : user.getPlatformRole();
    }
}
