package ma.teamslot.match.application;

/** SCRUM-165 : seuls les participants avec compte votent : réponse 403. */
public class MvpVoteNotAllowedException extends RuntimeException {
    public MvpVoteNotAllowedException() {
        super("Seuls les participants du match votent.");
    }
}
