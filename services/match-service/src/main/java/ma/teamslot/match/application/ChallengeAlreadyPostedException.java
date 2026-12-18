package ma.teamslot.match.application;

/** SCRUM-164 : le match a déjà un défi : réponse 409. */
public class ChallengeAlreadyPostedException extends RuntimeException {
    public ChallengeAlreadyPostedException() {
        super("Ce match a déjà un défi.");
    }
}
