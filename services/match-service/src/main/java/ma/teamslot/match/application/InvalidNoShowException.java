package ma.teamslot.match.application;

/** SCRUM-166 : liste vide ou participant qui ne joue pas ce match : réponse 400. */
public class InvalidNoShowException extends RuntimeException {
    public InvalidNoShowException() {
        super("Chaque absent doit être un participant du match.");
    }
}
