package ma.teamslot.match.application;

/** SCRUM-164 : aucun défi en attente sur ce match (absent ou déjà accepté) : réponse 409. */
public class NoOpenChallengeException extends RuntimeException {
    public NoOpenChallengeException() {
        super("Aucun défi en attente sur ce match.");
    }
}
