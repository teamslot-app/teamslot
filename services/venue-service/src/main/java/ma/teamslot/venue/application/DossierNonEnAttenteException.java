package ma.teamslot.venue.application;

/** SCRUM-137 : décision sur un dossier qui n'est pas EN_ATTENTE (409 application-not-pending). */
public class DossierNonEnAttenteException extends RuntimeException {

  public DossierNonEnAttenteException(String message) {
    super(message);
  }
}
