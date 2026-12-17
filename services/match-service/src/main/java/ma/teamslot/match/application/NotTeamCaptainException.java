package ma.teamslot.match.application;

/** SCRUM-164 : l'appelant n'est pas le capitaine de l'équipe indiquée : réponse 403. */
public class NotTeamCaptainException extends RuntimeException {
    public NotTeamCaptainException() {
        super("Seul le capitaine de l'équipe peut faire cette action.");
    }
}
