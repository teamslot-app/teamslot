package ma.teamslot.venue.application;

import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ma.teamslot.venue.application.StockageFichiers.LienTemporaire;

/** SCRUM-137 : un dossier vu par l'administrateur (AdminVenueApplication), avec des liens de 5 minutes. */
public record AdminDossierView(
    UUID ownerId, DossierTerrainView application, List<LienPhoto> photoLinks, LienTemporaire patenteLink) {

  public record LienPhoto(UUID photoId, URI url, Instant expiresAt) {}
}
