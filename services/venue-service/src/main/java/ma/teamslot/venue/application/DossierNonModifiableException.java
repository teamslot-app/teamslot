package ma.teamslot.venue.application;

/** SCRUM-144 : le dossier n'est pas en BROUILLON ni en REFUSE (409 application-not-editable). */
public class DossierNonModifiableException extends RuntimeException {

  public DossierNonModifiableException(String message) {
    super(message);
  }
}
