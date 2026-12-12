package ma.teamslot.venue.adapter.out.stockage;

import java.time.Duration;
import ma.teamslot.venue.application.StockageFichiers;
import ma.teamslot.venue.application.StockageIndisponibleException;

/**
 * SCRUM-144 : utilisé tant que le stockage n'est pas configuré (teamslot.stockage.endpoint absent),
 * par exemple sur un staging où MinIO (SCRUM-145) n'est pas encore déployé. Le service démarre et
 * tout le reste marche ; seules les routes de fichiers répondent 503.
 */
public class StockageIndisponible implements StockageFichiers {

  @Override
  public void deposer(Espace espace, String cle, byte[] contenu, String contentType) {
    throw new StockageIndisponibleException();
  }

  @Override
  public void supprimer(Espace espace, String cle) {
    throw new StockageIndisponibleException();
  }

  @Override
  public LienTemporaire lienTelechargement(Espace espace, String cle, Duration duree) {
    throw new StockageIndisponibleException();
  }

  @Override
  public LienTemporaire lienAffichage(Espace espace, String cle, String contentType, Duration duree) {
    throw new StockageIndisponibleException();
  }
}
