package ma.teamslot.match.application;

/** SCRUM-165 : l'appelant ne peut pas saisir le score de ce match : réponse 403. */
public class ResultNotAllowedException extends RuntimeException {
    public ResultNotAllowedException() {
        super("Seuls l'organisateur (match entre amis) ou les capitaines (défi) saisissent le score.");
    }
}
