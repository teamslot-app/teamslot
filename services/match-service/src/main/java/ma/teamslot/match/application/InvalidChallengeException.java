package ma.teamslot.match.application;

/** SCRUM-164 : défi incohérent (visibilité, équipe adverse) : réponse 400. Le message ne contient aucune valeur envoyée. */
public class InvalidChallengeException extends RuntimeException {
    public InvalidChallengeException(String message) {
        super(message);
    }
}
