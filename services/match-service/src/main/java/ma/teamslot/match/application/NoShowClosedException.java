package ma.teamslot.match.application;

/** SCRUM-166 : signalement hors de la fenêtre ou après la confirmation du score : réponse 409. */
public class NoShowClosedException extends RuntimeException {
    public NoShowClosedException() {
        super("Le signalement des absents n'est pas ouvert.");
    }
}
