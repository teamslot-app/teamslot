package ma.teamslot.venue.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import ma.teamslot.events.Outbox;
import ma.teamslot.venue.adapter.out.persistence.DossierTerrainEntity;
import ma.teamslot.venue.adapter.out.persistence.DossierTerrainPhotoRepository;
import ma.teamslot.venue.adapter.out.persistence.DossierTerrainRepository;
import ma.teamslot.venue.adapter.out.persistence.VenueEntity;
import ma.teamslot.venue.adapter.out.persistence.VenueRepository;
import ma.teamslot.venue.application.StockageFichiers.Espace;
import ma.teamslot.venue.application.StockageFichiers.LienTemporaire;
import ma.teamslot.venue.domain.Money;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * SCRUM-137 : un administrateur juge les dossiers de terrain envoyés (contrat venue.yaml 1.2.0).
 *
 * <p>Règles, dans cet ordre, pour chaque route :
 * <ol>
 *   <li>le rôle ADMIN vient du JWT vérifié (claim role), et il est vérifié avant toute lecture ;
 *   <li>un brouillon n'existe pas pour l'administrateur : même 404 qu'un dossier inconnu ;
 *   <li>personne ne juge son propre dossier (403) ;
 *   <li>seul un dossier EN_ATTENTE peut être jugé (409), sous verrou : jamais deux terrains.
 * </ol>
 * Chaque consultation et chaque décision est écrite dans les logs (administrateur, dossier, décision),
 * jamais les liens présignés ni le motif.
 */
@Service
public class AdministrationDossiersService {

  static final String ROLE_ADMIN = "ADMIN";
  static final Duration DUREE_LIENS = Duration.ofMinutes(5);
  static final int MOTIF_MINIMUM = 10;
  static final int MOTIF_MAXIMUM = 500;
  static final int TAILLE_PAGE_MAXIMUM = 100;
  static final String EVENEMENT_VALIDATION = "venue.application_approved";
  static final String EVENEMENT_REFUS = "venue.application_rejected";

  /** États visibles par l'administrateur : jamais BROUILLON. */
  private static final Set<String> ETATS_LISTABLES =
      Set.of(DossierTerrainEntity.EN_ATTENTE, DossierTerrainEntity.VALIDE, DossierTerrainEntity.REFUSE);

  private static final Logger LOG = LoggerFactory.getLogger(AdministrationDossiersService.class);

  private final DossierTerrainRepository dossiers;
  private final DossierTerrainPhotoRepository photos;
  private final VenueRepository venues;
  private final DossierTerrainService presentation;
  private final StockageFichiers stockage;
  private final JdbcTemplate jdbc;
  private final Outbox outbox;
  private final Clock clock;

  public AdministrationDossiersService(
      DossierTerrainRepository dossiers,
      DossierTerrainPhotoRepository photos,
      VenueRepository venues,
      DossierTerrainService presentation,
      StockageFichiers stockage,
      JdbcTemplate jdbc,
      Outbox outbox,
      Clock clock) {
    this.dossiers = dossiers;
    this.photos = photos;
    this.venues = venues;
    this.presentation = presentation;
    this.stockage = stockage;
    this.jdbc = jdbc;
    this.outbox = outbox;
    this.clock = clock;
  }

  /** GET /api/v1/admin/venue-applications */
  @Transactional(readOnly = true)
  public AdminDossierPage lister(String role, String statut, int page, int taille) {
    exigerAdmin(role);
    String etat = statut == null ? DossierTerrainEntity.EN_ATTENTE : statut;
    if (!ETATS_LISTABLES.contains(etat)) {
      throw new InvalidRequestException("État inconnu ou non listable : " + etat + ".");
    }
    if (page < 0 || taille < 1 || taille > TAILLE_PAGE_MAXIMUM) {
      throw new InvalidRequestException("Pagination invalide (taille de 1 à 100).");
    }
    Page<DossierTerrainEntity> resultat =
        dossiers.findByStatusOrderBySubmittedAtAscIdAsc(etat, PageRequest.of(page, taille));
    List<AdminDossierResume> contenu =
        resultat.getContent().stream()
            .map(
                d ->
                    new AdminDossierResume(
                        d.getId(),
                        d.getOwnerId(),
                        d.getStatus(),
                        d.getName(),
                        d.getAddress(),
                        d.getSubmittedAt()))
            .toList();
    return new AdminDossierPage(contenu, page, taille, resultat.getTotalElements());
  }

  /** GET /api/v1/admin/venue-applications/{id} */
  @Transactional(readOnly = true)
  public AdminDossierView consulter(UUID adminId, String role, UUID dossierId) {
    exigerAdmin(role);
    DossierTerrainEntity dossier =
        dossiers
            .findById(dossierId)
            .filter(AdministrationDossiersService::envoye)
            .orElseThrow(AdministrationDossiersService::introuvable);
    List<AdminDossierView.LienPhoto> liensPhotos =
        photos.findByApplicationIdOrderByPosition(dossier.getId()).stream()
            .map(
                p -> {
                  LienTemporaire lien =
                      stockage.lienAffichage(
                          Espace.PHOTOS, p.getObjectKey(), p.getContentType(), DUREE_LIENS);
                  return new AdminDossierView.LienPhoto(p.getId(), lien.url(), lien.expiresAt());
                })
            .toList();
    LienTemporaire lienPatente =
        dossier.getPatenteKey() == null
            ? null
            : stockage.lienTelechargement(Espace.PATENTES, dossier.getPatenteKey(), DUREE_LIENS);
    LOG.info("Admin {} consulte le dossier {} ({})", adminId, dossier.getId(), dossier.getStatus());
    return new AdminDossierView(dossier.getOwnerId(), presentation.vue(dossier), liensPhotos, lienPatente);
  }

  /**
   * POST …/{id}/approve : EN_ATTENTE -> VALIDE. Dans la même transaction : le terrain, ses équipements,
   * venue.created et venue.application_approved. Si un seul de ces pas échoue, rien n'est gardé.
   */
  @Transactional
  public DossierTerrainView valider(UUID adminId, String role, UUID dossierId) {
    exigerAdmin(role);
    DossierTerrainEntity dossier = dossierAJuger(adminId, dossierId);
    Instant now = clock.instant();
    VenueEntity terrain =
        venues.saveAndFlush(
            new VenueEntity(
                dossier.getOwnerId(),
                dossier.getName(),
                dossier.getLatitude(),
                dossier.getLongitude(),
                dossier.getPricePerHourCents(),
                dossier.getCurrency(),
                dossier.isAcceptsOnSitePayment()));
    for (DossierTerrainView.Equipement equipement : presentation.vue(dossier).equipment()) {
      // requête paramétrée (S8)
      jdbc.update(
          "insert into equipment (id, venue_id, name, price_cents) values (?, ?, ?, ?)",
          UUID.randomUUID(),
          terrain.getId(),
          equipement.name(),
          equipement.extraPrice().amount());
    }
    dossier.valider(terrain.getId(), now);
    dossiers.saveAndFlush(dossier);
    outbox.record(
        terrain.getId(),
        "venue.created",
        new VenueCreatedData(
            terrain.getId(),
            dossier.getOwnerId(),
            terrain.getName(),
            terrain.getLatitude(),
            terrain.getLongitude(),
            new Money(terrain.getPricePerHourCents(), terrain.getCurrency()),
            terrain.isAcceptsOnSitePayment()));
    outbox.record(
        dossier.getId(),
        EVENEMENT_VALIDATION,
        new VenueApplicationApprovedData(dossier.getId(), dossier.getOwnerId(), terrain.getId(), now));
    LOG.info("Admin {} valide le dossier {} : terrain {} créé", adminId, dossier.getId(), terrain.getId());
    return presentation.vue(dossier);
  }

  /** POST …/{id}/reject : EN_ATTENTE -> REFUSE, avec le motif lu par le propriétaire. */
  @Transactional
  public DossierTerrainView refuser(UUID adminId, String role, UUID dossierId, String motif) {
    exigerAdmin(role);
    String propre = motif == null ? "" : motif.strip();
    if (propre.length() < MOTIF_MINIMUM || propre.length() > MOTIF_MAXIMUM) {
      throw new InvalidRequestException("Le motif fait de 10 à 500 caractères.");
    }
    DossierTerrainEntity dossier = dossierAJuger(adminId, dossierId);
    Instant now = clock.instant();
    dossier.refuser(propre, now);
    dossiers.saveAndFlush(dossier);
    outbox.record(
        dossier.getId(),
        EVENEMENT_REFUS,
        new VenueApplicationRejectedData(dossier.getId(), dossier.getOwnerId(), now));
    LOG.info("Admin {} refuse le dossier {}", adminId, dossier.getId());
    return presentation.vue(dossier);
  }

  /** Verrouille le dossier, puis applique les règles 2, 3 et 4 de la classe. */
  private DossierTerrainEntity dossierAJuger(UUID adminId, UUID dossierId) {
    DossierTerrainEntity dossier =
        dossiers
            .findForUpdateById(dossierId)
            .filter(AdministrationDossiersService::envoye)
            .orElseThrow(AdministrationDossiersService::introuvable);
    if (dossier.getOwnerId().equals(adminId)) {
      LOG.warn("Admin {} a tenté de juger son propre dossier {}", adminId, dossier.getId());
      throw new ForbiddenException("Personne ne juge son propre dossier.");
    }
    if (!dossier.estEnAttente()) {
      throw new DossierNonEnAttenteException(
          "Le dossier n'est plus en attente (état " + dossier.getStatus() + ").");
    }
    return dossier;
  }

  private static boolean envoye(DossierTerrainEntity dossier) {
    return !DossierTerrainEntity.BROUILLON.equals(dossier.getStatus());
  }

  private static void exigerAdmin(String role) {
    if (!ROLE_ADMIN.equals(role)) {
      throw new ForbiddenException("Réservé aux administrateurs.");
    }
  }

  private static NotFoundException introuvable() {
    return new NotFoundException("Aucun dossier de terrain envoyé avec cet identifiant.");
  }
}
