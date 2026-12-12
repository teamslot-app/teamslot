package ma.teamslot.venue.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import ma.teamslot.events.Outbox;
import ma.teamslot.venue.adapter.out.persistence.DossierTerrainEntity;
import ma.teamslot.venue.adapter.out.persistence.DossierTerrainPhotoEntity;
import ma.teamslot.venue.adapter.out.persistence.DossierTerrainPhotoRepository;
import ma.teamslot.venue.adapter.out.persistence.DossierTerrainRepository;
import ma.teamslot.venue.application.DossierTerrainView.Equipement;
import ma.teamslot.venue.application.StockageFichiers.Espace;
import ma.teamslot.venue.application.StockageFichiers.LienTemporaire;
import ma.teamslot.venue.domain.Money;
import ma.teamslot.venue.domain.TypeFichier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * SCRUM-144 : le dossier de terrain d'un propriétaire, sa demande pour devenir gérant.
 *
 * <p>Le propriétaire est toujours le sub du JWT vérifié (ownerId), jamais une valeur de la requête :
 * un compte ne peut atteindre que son propre dossier. Le terrain (ligne venue) n'est créé qu'à la
 * validation par un administrateur (SCRUM-137).
 */
@Service
public class DossierTerrainService {

  static final int PHOTOS_MAXIMUM = 6;
  static final long TAILLE_MAXIMUM = 5L * 1024 * 1024;
  static final Duration DUREE_LIEN_PATENTE = Duration.ofMinutes(5);
  static final String EVENEMENT_ENVOI = "venue.application_submitted";

  private static final Set<TypeFichier> TYPES_PHOTO =
      Set.of(TypeFichier.JPEG, TypeFichier.PNG, TypeFichier.WEBP);
  private static final Set<TypeFichier> TYPES_PATENTE =
      Set.of(TypeFichier.PDF, TypeFichier.JPEG, TypeFichier.PNG);
  private static final TypeReference<List<Equipement>> LISTE_EQUIPEMENTS = new TypeReference<>() {};

  private final DossierTerrainRepository dossiers;
  private final DossierTerrainPhotoRepository photos;
  private final StockageFichiers stockage;
  private final Outbox outbox;
  private final JsonMapper json;
  private final Clock clock;

  public DossierTerrainService(
      DossierTerrainRepository dossiers,
      DossierTerrainPhotoRepository photos,
      StockageFichiers stockage,
      Outbox outbox,
      JsonMapper json,
      Clock clock) {
    this.dossiers = dossiers;
    this.photos = photos;
    this.stockage = stockage;
    this.outbox = outbox;
    this.json = json;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public DossierTerrainView monDossier(UUID ownerId) {
    return vue(dossiers.findByOwnerId(ownerId).orElseThrow(DossierTerrainService::introuvable));
  }

  /** PUT /me : crée le brouillon s'il n'existe pas, sinon remplace ses champs. */
  @Transactional
  public DossierTerrainView enregistrerBrouillon(UUID ownerId, BrouillonCommand commande) {
    if ((commande.latitude() == null) != (commande.longitude() == null)) {
      throw new InvalidRequestException("La latitude et la longitude vont ensemble.");
    }
    List<Equipement> equipements = commande.equipment() == null ? List.of() : commande.equipment();
    Money prix = commande.pricePerHour();
    for (Equipement equipement : equipements) {
      if (prix == null || !equipement.extraPrice().currency().equals(prix.currency())) {
        throw new InvalidRequestException(
            "Un équipement doit avoir la devise du prix du terrain (prix à renseigner d'abord).");
      }
    }
    Instant now = clock.instant();
    DossierTerrainEntity dossier =
        dossiers
            .findForUpdateByOwnerId(ownerId)
            .orElseGet(() -> dossiers.saveAndFlush(new DossierTerrainEntity(ownerId, now)));
    exigerModifiable(dossier);
    dossier.remplacerChamps(
        new DossierTerrainEntity.Champs(
            nettoyer(commande.name()),
            nettoyer(commande.description()),
            nettoyer(commande.address()),
            commande.latitude(),
            commande.longitude(),
            prix == null ? null : prix.amount(),
            prix == null ? null : prix.currency(),
            Boolean.TRUE.equals(commande.acceptsOnSitePayment()),
            enJson(equipements)),
        now);
    return vue(dossier);
  }

  @Transactional
  public DossierTerrainView.Photo ajouterPhoto(UUID ownerId, byte[] contenu) {
    DossierTerrainEntity dossier = dossierAModifier(ownerId);
    List<DossierTerrainPhotoEntity> existantes =
        photos.findByApplicationIdOrderByPosition(dossier.getId());
    if (existantes.size() >= PHOTOS_MAXIMUM) {
      throw new InvalidRequestException("6 photos au maximum par dossier.");
    }
    TypeFichier type = typeAccepte(contenu, TYPES_PHOTO, "une photo JPEG, PNG ou WebP");
    NettoyageImage.ImageNettoyee image = NettoyageImage.nettoyer(contenu, type);

    UUID photoId = UUID.randomUUID();
    String cle = "dossiers/" + dossier.getId() + "/photos/" + photoId + "." + image.type().extension();
    Instant now = clock.instant();
    DossierTerrainPhotoEntity photo =
        photos.saveAndFlush(
            new DossierTerrainPhotoEntity(
                photoId,
                dossier.getId(),
                cle,
                image.type().contentType(),
                image.contenu().length,
                premierePositionLibre(existantes),
                now));
    dossier.toucher(now);
    // Dépôt après l'écriture en base : s'il échoue, l'exception annule la transaction.
    stockage.deposer(Espace.PHOTOS, cle, image.contenu(), image.type().contentType());
    return vuePhoto(photo);
  }

  @Transactional
  public void supprimerPhoto(UUID ownerId, UUID photoId) {
    DossierTerrainEntity dossier = dossierAModifier(ownerId);
    DossierTerrainPhotoEntity photo =
        photos
            .findByIdAndApplicationId(photoId, dossier.getId())
            .orElseThrow(DossierTerrainService::introuvable);
    photos.delete(photo);
    dossier.toucher(clock.instant());
    supprimerApresValidation(Espace.PHOTOS, photo.getObjectKey());
  }

  @Transactional
  public DossierTerrainView.Patente deposerPatente(UUID ownerId, byte[] contenu) {
    DossierTerrainEntity dossier = dossierAModifier(ownerId);
    TypeFichier type = typeAccepte(contenu, TYPES_PATENTE, "un PDF, un JPEG ou un PNG");
    byte[] aStocker = contenu;
    TypeFichier typeStocke = type;
    if (type.estImage()) {
      NettoyageImage.ImageNettoyee image = NettoyageImage.nettoyer(contenu, type);
      aStocker = image.contenu();
      typeStocke = image.type();
    }
    String ancienneCle = dossier.getPatenteKey();
    String cle = "dossiers/" + dossier.getId() + "/patente/" + UUID.randomUUID() + "." + typeStocke.extension();
    dossier.remplacerPatente(cle, typeStocke.contentType(), aStocker.length, clock.instant());
    dossiers.saveAndFlush(dossier);
    stockage.deposer(Espace.PATENTES, cle, aStocker, typeStocke.contentType());
    if (ancienneCle != null) {
      supprimerApresValidation(Espace.PATENTES, ancienneCle);
    }
    return vuePatente(dossier);
  }

  /** Lien temporaire pour l'auteur du dossier (l'accès admin viendra avec SCRUM-137). */
  @Transactional(readOnly = true)
  public LienTemporaire lienPatente(UUID ownerId) {
    DossierTerrainEntity dossier =
        dossiers.findByOwnerId(ownerId).orElseThrow(DossierTerrainService::introuvable);
    if (dossier.getPatenteKey() == null) {
      throw introuvable();
    }
    return stockage.lienTelechargement(Espace.PATENTES, dossier.getPatenteKey(), DUREE_LIEN_PATENTE);
  }

  /** BROUILLON ou REFUSE -> EN_ATTENTE, et venue.application_submitted dans la même transaction. */
  @Transactional
  public DossierTerrainView envoyer(UUID ownerId) {
    DossierTerrainEntity dossier = dossierAModifier(ownerId);
    List<String> manquants = new ArrayList<>();
    if (dossier.getName() == null) {
      manquants.add("nom");
    }
    if (dossier.getAddress() == null) {
      manquants.add("adresse");
    }
    if (dossier.getLatitude() == null) {
      manquants.add("position sur la carte");
    }
    if (dossier.getPricePerHourCents() == null) {
      manquants.add("prix par heure");
    }
    if (photos.findByApplicationIdOrderByPosition(dossier.getId()).isEmpty()) {
      manquants.add("au moins une photo");
    }
    if (dossier.getPatenteKey() == null) {
      manquants.add("patente");
    }
    if (!manquants.isEmpty()) {
      throw new DossierIncompletException(manquants);
    }
    Instant now = clock.instant();
    dossier.envoyer(now);
    dossiers.saveAndFlush(dossier);
    outbox.record(
        dossier.getId(),
        EVENEMENT_ENVOI,
        new VenueApplicationSubmittedData(dossier.getId(), ownerId, now));
    return vue(dossier);
  }

  private DossierTerrainEntity dossierAModifier(UUID ownerId) {
    DossierTerrainEntity dossier =
        dossiers.findForUpdateByOwnerId(ownerId).orElseThrow(DossierTerrainService::introuvable);
    exigerModifiable(dossier);
    return dossier;
  }

  private static void exigerModifiable(DossierTerrainEntity dossier) {
    if (!dossier.estModifiable()) {
      throw new DossierNonModifiableException(
          "Le dossier ne peut plus être modifié (état " + dossier.getStatus() + ").");
    }
  }

  private static TypeFichier typeAccepte(byte[] contenu, Set<TypeFichier> acceptes, String attendu) {
    if (contenu == null || contenu.length == 0) {
      throw new InvalidRequestException("Fichier vide.");
    }
    if (contenu.length > TAILLE_MAXIMUM) {
      throw new InvalidRequestException("Fichier trop lourd (5 Mo au maximum).");
    }
    return TypeFichier.detecter(contenu)
        .filter(acceptes::contains)
        .orElseThrow(() -> new InvalidRequestException("Type de fichier refusé : il faut " + attendu + "."));
  }

  private static int premierePositionLibre(List<DossierTerrainPhotoEntity> existantes) {
    Set<Integer> prises =
        existantes.stream().map(DossierTerrainPhotoEntity::getPosition).collect(Collectors.toSet());
    int position = 0;
    while (prises.contains(position)) {
      position++;
    }
    return position;
  }

  /**
   * L'objet n'est supprimé du stockage qu'une fois la transaction validée : si elle est annulée,
   * la base garde la ligne et le fichier existe toujours.
   */
  private void supprimerApresValidation(Espace espace, String cle) {
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCommit() {
            stockage.supprimer(espace, cle);
          }
        });
  }

  private static String nettoyer(String valeur) {
    if (valeur == null) {
      return null;
    }
    String propre = valeur.strip();
    return propre.isEmpty() ? null : propre;
  }

  private String enJson(List<Equipement> equipements) {
    List<Equipement> propres =
        equipements.stream()
            .map(e -> new Equipement(e.name() == null ? null : e.name().strip(), e.extraPrice()))
            .toList();
    for (Equipement e : propres) {
      if (e.name() == null || e.name().isEmpty() || e.extraPrice() == null) {
        throw new InvalidRequestException("Chaque équipement a un nom et un supplément.");
      }
    }
    try {
      return json.writeValueAsString(propres);
    } catch (JacksonException e) {
      throw new IllegalStateException("Équipements impossibles à enregistrer.", e);
    }
  }

  private List<Equipement> depuisJson(String valeur) {
    try {
      return json.readValue(valeur, LISTE_EQUIPEMENTS);
    } catch (JacksonException e) {
      throw new IllegalStateException("Équipements illisibles en base.", e);
    }
  }

  /** Aussi utilisée par AdministrationDossiersService (SCRUM-137) : une seule façon de présenter un dossier. */
  DossierTerrainView vue(DossierTerrainEntity d) {
    List<DossierTerrainView.Photo> listePhotos =
        photos.findByApplicationIdOrderByPosition(d.getId()).stream()
            .map(DossierTerrainService::vuePhoto)
            .toList();
    Money prix =
        d.getPricePerHourCents() == null ? null : new Money(d.getPricePerHourCents(), d.getCurrency());
    return new DossierTerrainView(
        d.getId(),
        d.getStatus(),
        d.getName(),
        d.getDescription(),
        d.getAddress(),
        d.getLatitude(),
        d.getLongitude(),
        prix,
        d.isAcceptsOnSitePayment(),
        depuisJson(d.getEquipment()),
        listePhotos,
        vuePatente(d),
        d.getRefusalReason(),
        d.getVenueId(),
        d.getSubmittedAt(),
        d.getCreatedAt(),
        d.getUpdatedAt());
  }

  private static DossierTerrainView.Photo vuePhoto(DossierTerrainPhotoEntity p) {
    return new DossierTerrainView.Photo(p.getId(), p.getContentType(), p.getSizeBytes(), p.getPosition());
  }

  private static DossierTerrainView.Patente vuePatente(DossierTerrainEntity d) {
    if (d.getPatenteKey() == null) {
      return null;
    }
    return new DossierTerrainView.Patente(
        d.getPatenteContentType(), d.getPatenteSizeBytes(), d.getPatenteUploadedAt());
  }

  private static NotFoundException introuvable() {
    return new NotFoundException("Aucun dossier de terrain.");
  }
}
