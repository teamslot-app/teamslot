package ma.teamslot.match.application;

/** SCRUM-165 : vote hors de la fenêtre (avant le début ou plus de 24 h après la fin du match) : réponse 409. */
public class MvpVoteClosedException extends RuntimeException {
    public MvpVoteClosedException() {
        super("Le vote du MVP n'est pas ouvert.");
    }
}
