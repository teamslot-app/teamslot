package ma.teamslot.match.application;

/** SCRUM-165 : une seule voix par votant : réponse 409. */
public class MvpAlreadyVotedException extends RuntimeException {
    public MvpAlreadyVotedException() {
        super("Tu as déjà voté pour ce match.");
    }
}
