package ma.teamslot.venue.application;

import java.util.List;

/** SCRUM-144 : envoi d'un dossier auquel il manque des éléments (409 application-incomplete). */
public class DossierIncompletException extends RuntimeException {

  private final List<String> manquants;

  public DossierIncompletException(List<String> manquants) {
    super("Dossier incomplet : " + String.join(", ", manquants) + ".");
    this.manquants = List.copyOf(manquants);
  }

  public List<String> getManquants() {
    return manquants;
  }
}
