package ma.teamslot.match.application;

/** SCRUM-164 : le match a déjà commencé ou est annulé, le défi n'est plus possible : réponse 409. */
public class MatchAlreadyStartedException extends RuntimeException {
    public MatchAlreadyStartedException() {
        super("Le match a déjà commencé.");
    }
}
