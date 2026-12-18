package ma.teamslot.match.application;

/** SCRUM-165 : score ou vote avant le début du match : réponse 409. */
public class MatchNotStartedException extends RuntimeException {
    public MatchNotStartedException() {
        super("Le match n'a pas encore commencé.");
    }
}
