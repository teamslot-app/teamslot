package ma.teamslot.venue.application;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;

/**
 * SCRUM-144 : port de sortie vers le stockage d'objets (MinIO en local et sur le cluster).
 * Le métier ne connaît ni MinIO ni S3 : l'adaptateur adapter/out/stockage/S3Stockage l'implémente,
 * et on pourrait changer de stockage sans toucher DossierTerrainService.
 */
public interface StockageFichiers {

  /** Les deux espaces de stockage (buckets) de SCRUM-145. */
  enum Espace {
    /** Photos des terrains. */
    PHOTOS,
    /** Patentes : privées, jamais d'accès anonyme. */
    PATENTES
  }

  void deposer(Espace espace, String cle, byte[] contenu, String contentType);

  void supprimer(Espace espace, String cle);

  /**
   * Lien présigné en lecture seule, valable {@code duree}, qui force le téléchargement
   * (Content-Disposition attachment) : le fichier n'est jamais affiché dans l'application.
   */
  LienTemporaire lienTelechargement(Espace espace, String cle, Duration duree);

  /**
   * SCRUM-137 : lien présigné en lecture seule, valable {@code duree}, pour afficher une photo
   * (Content-Disposition inline, Content-Type imposé par le serveur à partir du type vérifié au dépôt).
   * Jamais pour une patente : une patente est toujours téléchargée.
   */
  LienTemporaire lienAffichage(Espace espace, String cle, String contentType, Duration duree);

  record LienTemporaire(URI url, Instant expiresAt) {}
}
