package ma.teamslot.venue.application;

/** SCRUM-144 : le stockage des fichiers n'est pas configuré (503). */
public class StockageIndisponibleException extends RuntimeException {

  public StockageIndisponibleException() {
    super("Le stockage des fichiers est indisponible.");
  }
}
