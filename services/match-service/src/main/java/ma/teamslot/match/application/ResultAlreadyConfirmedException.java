package ma.teamslot.match.application;

/** SCRUM-165 : le score est déjà confirmé : réponse 409. */
public class ResultAlreadyConfirmedException extends RuntimeException {
    public ResultAlreadyConfirmedException() {
        super("Le score est déjà confirmé.");
    }
}
