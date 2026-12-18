package ma.teamslot.match.application;

/** SCRUM-164 : défi direct adressé à une autre équipe : réponse 403. */
public class ChallengeNotForYourTeamException extends RuntimeException {
    public ChallengeNotForYourTeamException() {
        super("Ce défi est adressé à une autre équipe.");
    }
}
