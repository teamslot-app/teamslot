package ma.teamslot.identity.application;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import ma.teamslot.events.Outbox;
import ma.teamslot.identity.adapter.out.persistence.PasswordResetEntity;
import ma.teamslot.identity.adapter.out.persistence.PasswordResetRepository;
import ma.teamslot.identity.adapter.out.persistence.UserEntity;
import ma.teamslot.identity.adapter.out.persistence.UserRepository;
import ma.teamslot.identity.application.VerificationEmailService.CodeDemande;
import ma.teamslot.identity.application.VerificationEmailService.Resultat;
import ma.teamslot.identity.domain.PolitiqueMotDePasse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Changer son mot de passe (connecté) et le réinitialiser (mot de passe oublié, code par e-mail). Dans les deux cas,
 * toutes les sessions du compte sont fermées : celui qui aurait volé l'ancien mot de passe est déconnecté.
 */
@Service
public class MotDePasseService {

    public static final String EVENEMENT = "identity.password_reset_requested";
    static final Duration VALIDITE = Duration.ofMinutes(15);
    static final int ESSAIS_MAX = 5;

    private final UserRepository users;
    private final PasswordResetRepository demandes;
    private final PasswordEncoder encodeur;
    private final RefreshTokenStore sessions;
    private final AuthService auth;
    private final Outbox outbox;
    private final LimiteRenvoiCode limiteEnvois;
    private final LimiteMotDePasse limiteEssais;
    private final SecureRandom aleatoire = new SecureRandom();
    private final Clock horloge = Clock.systemUTC();
    /** Empreinte factice : comparée quand il n'y a pas de code, pour que la réponse prenne le même temps. */
    private final String empreinteFactice;

    public MotDePasseService(UserRepository users, PasswordResetRepository demandes, PasswordEncoder encodeur,
                             RefreshTokenStore sessions, AuthService auth, Outbox outbox,
                             LimiteRenvoiCode limiteEnvois, LimiteMotDePasse limiteEssais) {
        this.users = users;
        this.demandes = demandes;
        this.encodeur = encodeur;
        this.sessions = sessions;
        this.auth = auth;
        this.outbox = outbox;
        this.limiteEnvois = limiteEnvois;
        this.limiteEssais = limiteEssais;
        this.empreinteFactice = encodeur.encode("000000-" + UUID.randomUUID());
    }

    /** Mot de passe actuel exigé : un téléphone laissé ouvert ne suffit pas pour prendre le compte. */
    @Transactional
    public TokenPair changer(UUID moi, String actuel, String nouveau) {
        long attente = limiteEssais.attendreAvantEssai(moi);
        if (attente > 0) {
            throw new AuthErrors.TooManyPasswordAttempts(attente);
        }
        UserEntity user = users.findById(moi).orElseThrow(AuthErrors.AccountNotFound::new);
        if (!encodeur.matches(actuel, user.getPasswordHash())) {
            throw new AuthErrors.WrongPassword();
        }
        limiteEssais.effacer(moi);
        remplacer(user, nouveau);
        return auth.nouvelleSession(user);
    }

    /** Envoie un code si un compte a cet e-mail, vérifié. Ne dit jamais ce qui s'est passé (toujours 202). */
    @Transactional
    public void demanderCode(String emailSaisi) {
        String email = normaliser(emailSaisi);
        // Compteur séparé de celui de la vérification de l'e-mail
        if (!limiteEnvois.autoriser("mot-de-passe:" + email)) {
            return;
        }
        String code = "%06d".formatted(aleatoire.nextInt(1_000_000));
        // Haché dans tous les cas : le temps de réponse ne dit pas si le compte existe
        String empreinte = encodeur.encode(code);
        users.findByEmail(email).filter(UserEntity::isEmailVerified).ifPresent(u -> publier(u, code, empreinte));
    }

    private void publier(UserEntity user, String code, String empreinte) {
        Instant maintenant = Instant.now(horloge);
        Instant echeance = maintenant.plus(VALIDITE);
        PasswordResetEntity demande = demandes.findById(user.getId())
                .orElseGet(() -> new PasswordResetEntity(user.getId(), empreinte, echeance, maintenant));
        demande.remplacer(empreinte, echeance, maintenant);
        demandes.save(demande);
        outbox.record(user.getId(), EVENEMENT,
                new CodeDemande(user.getId(), user.getEmail(), user.getDisplayName(), code, echeance));
    }

    /**
     * Un e-mail inconnu donne CODE_INVALIDE, comme un mauvais code. Un mauvais essai reste compté (pas d'exception).
     * Un mot de passe trop faible lève WeakPassword : la transaction est annulée et le code reste utilisable.
     */
    @Transactional
    public Resultat reinitialiser(String emailSaisi, String code, String nouveau) {
        Optional<UserEntity> user = users.findByEmail(normaliser(emailSaisi));
        Optional<PasswordResetEntity> enCours = user.flatMap(u -> demandes.findForUpdate(u.getId()));
        if (enCours.isEmpty()) {
            encodeur.matches(code, empreinteFactice);
            return Resultat.CODE_INVALIDE;
        }
        PasswordResetEntity demande = enCours.get();
        if (demande.getAttempts() >= ESSAIS_MAX) {
            return Resultat.TROP_D_ESSAIS;
        }
        if (!Instant.now(horloge).isBefore(demande.getExpiresAt())) {
            return Resultat.CODE_EXPIRE;
        }
        if (!encodeur.matches(code, demande.getCodeHash())) {
            demande.compterUnEssai();
            return Resultat.CODE_INVALIDE;
        }
        remplacer(user.get(), nouveau);
        demandes.delete(demande);
        limiteEssais.effacer(user.get().getId());
        return Resultat.VERIFIE;
    }

    private void remplacer(UserEntity user, String nouveau) {
        List<String> violations = PolitiqueMotDePasse.violations(nouveau, user.getEmail(), user.getDisplayName(),
                user.getPhone());
        if (violations.isEmpty() && encodeur.matches(nouveau, user.getPasswordHash())) {
            violations = List.of("être différent de l'ancien");
        }
        if (!violations.isEmpty()) {
            throw new AuthErrors.WeakPassword(violations);
        }
        user.changerMotDePasse(encodeur.encode(nouveau));
        sessions.revokeAllForUser(user.getId());
    }

    private static String normaliser(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }
}
