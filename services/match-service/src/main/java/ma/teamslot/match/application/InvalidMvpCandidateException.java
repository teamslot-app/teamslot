package ma.teamslot.match.application;

/** SCRUM-165 : candidat absent du match, ou vote pour soi-même : réponse 400. */
public class InvalidMvpCandidateException extends RuntimeException {
    public InvalidMvpCandidateException(String message) {
        super(message);
    }
}
