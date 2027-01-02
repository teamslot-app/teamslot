package ma.teamslot.identity.adapter.out.persistence;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import ma.teamslot.identity.domain.ManagerStatus;
import ma.teamslot.identity.domain.PlatformRole;

@Entity
@Table(name = "app_user")
public class UserEntity {

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = 20)
    private String phone;

    @Column(name = "phone_verified", nullable = false)
    private boolean phoneVerified;

    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;

    @Column(name = "display_name", nullable = false, length = 40)
    private String displayName;

    @Enumerated(EnumType.STRING)
    @Column(name = "platform_role", nullable = false, length = 20)
    private PlatformRole platformRole;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    /** SCRUM-132 : en minuscules, unique ; null pour les comptes créés avant l'inscription v2. */
    @Column(length = 254, unique = true)
    private String email;

    @Column(name = "email_verified", nullable = false)
    private boolean emailVerified;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(name = "phone_country", length = 2)
    private String phoneCountry;

    /** SCRUM-136 : état du dossier de terrain (envoi : Sprint 4). Ne change jamais platformRole à lui seul. */
    @Enumerated(EnumType.STRING)
    @Column(name = "manager_status", nullable = false, length = 10)
    private ManagerStatus managerStatus = ManagerStatus.NONE;

    @Column(name = "manager_requested_at")
    private Instant managerRequestedAt;

    protected UserEntity() {
        // pour JPA
    }

    public UserEntity(UUID id, String phone, String passwordHash, String displayName,
                      PlatformRole platformRole, Instant createdAt) {
        this.id = id;
        this.phone = phone;
        this.phoneVerified = false;
        this.passwordHash = passwordHash;
        this.displayName = displayName;
        this.platformRole = platformRole;
        this.createdAt = createdAt;
    }

    /** SCRUM-132 : inscription v2. L'e-mail n'est pas vérifié à la création (SCRUM-133). */
    public UserEntity(UUID id, String phone, String passwordHash, String displayName, PlatformRole platformRole,
                      Instant createdAt, String email, LocalDate birthDate, String phoneCountry) {
        this(id, phone, passwordHash, displayName, platformRole, createdAt);
        this.email = email;
        this.emailVerified = false;
        this.birthDate = birthDate;
        this.phoneCountry = phoneCountry;
    }

    public UUID getId() { return id; }
    public String getPhone() { return phone; }
    public boolean isPhoneVerified() { return phoneVerified; }
    public String getPasswordHash() { return passwordHash; }
    public String getDisplayName() { return displayName; }
    public PlatformRole getPlatformRole() { return platformRole; }
    public Instant getCreatedAt() { return createdAt; }
    public String getEmail() { return email; }
    public boolean isEmailVerified() { return emailVerified; }
    public LocalDate getBirthDate() { return birthDate; }
    public String getPhoneCountry() { return phoneCountry; }
    public ManagerStatus getManagerStatus() { return managerStatus; }

    /** Empreinte BCrypt du nouveau mot de passe, jamais le mot de passe lui-même. */
    public void changerMotDePasse(String nouvelleEmpreinte) {
        this.passwordHash = nouvelleEmpreinte;
    }

    /** SCRUM-133 : le code reçu par e-mail a été saisi correctement. */
    public void marquerEmailVerifie() {
        this.emailVerified = true;
    }

    /** SCRUM-95 : seul le surnom se modifie depuis le profil ; ProfilService le nettoie et le valide avant. */
    public void changerSurnom(String surnom) {
        this.displayName = surnom;
    }
    public Instant getManagerRequestedAt() { return managerRequestedAt; }

    /**
     * SCRUM-144 : le dossier de terrain a été envoyé (venue.application_submitted).
     * NONE ou REJECTED -> PENDING. Un compte déjà gérant (APPROVED) ne repasse jamais en attente.
     * @return true si l'état a changé
     */
    public boolean demanderGerance(Instant envoyeLe) {
        if (managerStatus == ManagerStatus.APPROVED || managerStatus == ManagerStatus.PENDING) {
            return false;
        }
        this.managerStatus = ManagerStatus.PENDING;
        this.managerRequestedAt = envoyeLe;
        return true;
    }

    /**
     * SCRUM-137 : un administrateur a validé le dossier (venue.application_approved). Le compte devient
     * gérant ; un rôle plus élevé enregistré en base n'est jamais abaissé.
     * @return true si l'état a changé
     */
    public boolean devenirGerant() {
        if (managerStatus == ManagerStatus.APPROVED && platformRole != PlatformRole.PLAYER) {
            return false;
        }
        this.managerStatus = ManagerStatus.APPROVED;
        if (platformRole == PlatformRole.PLAYER) {
            this.platformRole = PlatformRole.VENUE_MANAGER;
        }
        return true;
    }

    /**
     * SCRUM-137 : un administrateur a refusé le dossier (venue.application_rejected). Seule une demande en
     * attente passe en REJECTED ; un compte déjà gérant n'est jamais rétrogradé par un vieux refus.
     * @return true si l'état a changé
     */
    public boolean refuserGerance() {
        if (managerStatus != ManagerStatus.PENDING) {
            return false;
        }
        this.managerStatus = ManagerStatus.REJECTED;
        return true;
    }

}
