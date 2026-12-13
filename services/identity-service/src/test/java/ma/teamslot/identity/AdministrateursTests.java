package ma.teamslot.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import ma.teamslot.identity.adapter.out.persistence.UserEntity;
import ma.teamslot.identity.application.Administrateurs;
import ma.teamslot.identity.domain.PlatformRole;
import org.junit.jupiter.api.Test;

/** SCRUM-137 : seule une adresse vérifiée de TEAMSLOT_ADMIN_EMAILS donne le rôle ADMIN dans le jeton. */
class AdministrateursTests {

    private final Administrateurs admins = new Administrateurs(" Admin@TeamSlot.ma , autre@exemple.ma ,, ");

    @Test
    void adresse_verifiee_de_la_liste_donne_admin_sans_tenir_compte_de_la_casse() {
        UserEntity compte = compte("admin@teamslot.ma", PlatformRole.PLAYER);
        compte.marquerEmailVerifie();
        assertThat(admins.roleEffectif(compte)).isEqualTo(PlatformRole.ADMIN);
    }

    @Test
    void adresse_non_verifiee_ne_donne_pas_admin() {
        UserEntity compte = compte("admin@teamslot.ma", PlatformRole.PLAYER);
        assertThat(admins.roleEffectif(compte)).isEqualTo(PlatformRole.PLAYER);
    }

    @Test
    void adresse_hors_liste_garde_son_role() {
        UserEntity compte = compte("gerant@exemple.ma", PlatformRole.VENUE_MANAGER);
        compte.marquerEmailVerifie();
        assertThat(admins.roleEffectif(compte)).isEqualTo(PlatformRole.VENUE_MANAGER);
    }

    @Test
    void compte_sans_email_et_liste_vide() {
        UserEntity ancien = new UserEntity(UUID.randomUUID(), "+212600000001", "hash", "Ancien",
                PlatformRole.PLAYER, Instant.now());
        assertThat(admins.estAdministrateur(ancien)).isFalse();
        UserEntity compte = compte("admin@teamslot.ma", PlatformRole.PLAYER);
        compte.marquerEmailVerifie();
        assertThat(new Administrateurs("").estAdministrateur(compte)).isFalse();
    }

    private static UserEntity compte(String email, PlatformRole role) {
        return new UserEntity(UUID.randomUUID(), "+212600000000", "hash", "Compte", role, Instant.now(),
                email, LocalDate.of(2000, 1, 1), "MA");
    }
}
