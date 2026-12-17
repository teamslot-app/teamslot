package ma.teamslot.match.application;

/** SCRUM-166 : seul l'organisateur signale les absents : réponse 403. */
public class NoShowNotAllowedException extends RuntimeException {
    public NoShowNotAllowedException() {
        super("Seul l'organisateur signale les absents.");
    }
}
