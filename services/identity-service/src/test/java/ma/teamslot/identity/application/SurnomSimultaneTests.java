package ma.teamslot.identity.application;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.sql.SQLIntegrityConstraintViolationException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.events.Outbox;
import ma.teamslot.identity.adapter.out.persistence.UserEntity;
import ma.teamslot.identity.adapter.out.persistence.UserRepository;
import ma.teamslot.identity.domain.PlatformRole;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Deux demandes au même instant : la vérification ne voit rien, c'est l'index unique de MySQL qui refuse la seconde.
 * Le dépôt est simulé, car ce moment précis ne se reproduit pas à coup sûr avec une vraie base.
 */
class SurnomSimultaneTests {

    private final UserRepository users = mock(UserRepository.class);
    private final Outbox outbox = mock(Outbox.class);
    private final UUID moi = UUID.randomUUID();

    private static DataIntegrityViolationException doublon(String index) {
        return new DataIntegrityViolationException("refus", new SQLIntegrityConstraintViolationException(
                "Duplicate entry 'x' for key 'app_user." + index + "'"));
    }

    private void profilExistant() {
        when(users.findById(moi)).thenReturn(Optional.of(new UserEntity(moi, "+212600000000", "h", "Avant",
                PlatformRole.PLAYER, Instant.now())));
    }

    private AuthService inscription() {
        return new AuthService(users, mock(RefreshTokenStore.class), mock(PasswordEncoder.class),
                mock(TokenService.class), 30, outbox, mock(VerificationEmailService.class),
                mock(Administrateurs.class));
    }

    private static AuthService.Inscription demande() {
        return new AuthService.Inscription("+212612345678", "Essai-Essai-1", "Laila", null, null, null);
    }

    @Test
    void profil_le_surnom_pris_entre_temps_donne_surnom_deja_pris() {
        profilExistant();
        when(users.saveAndFlush(any())).thenThrow(doublon("uk_app_user_display_name"));
        ProfilService profil = new ProfilService(users);

        assertThatThrownBy(() -> profil.changerSurnom(moi, "Laila")).isInstanceOf(AuthErrors.DisplayNameTaken.class);
    }

    @Test
    void profil_une_autre_erreur_de_la_base_n_est_pas_cachee() {
        profilExistant();
        when(users.saveAndFlush(any())).thenThrow(doublon("phone"));
        ProfilService profil = new ProfilService(users);

        assertThatThrownBy(() -> profil.changerSurnom(moi, "Laila"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void inscription_le_surnom_pris_entre_temps_donne_surnom_deja_pris_et_aucun_evenement() {
        when(users.saveAndFlush(any())).thenThrow(doublon("uk_app_user_display_name"));
        AuthService service = inscription();
        AuthService.Inscription demande = demande();

        assertThatThrownBy(() -> service.register(demande)).isInstanceOf(AuthErrors.DisplayNameTaken.class);
        verifyNoInteractions(outbox);
    }

    @Test
    void inscription_le_numero_pris_entre_temps_garde_le_message_vague() {
        when(users.saveAndFlush(any())).thenThrow(doublon("phone"));
        AuthService service = inscription();
        AuthService.Inscription demande = demande();

        assertThatThrownBy(() -> service.register(demande)).isInstanceOf(AuthErrors.AccountAlreadyExists.class);
    }
}
