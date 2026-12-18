package ma.teamslot.match.application;

/** SCRUM-166 : absents déjà signalés pour ce match : réponse 409. */
public class NoShowAlreadyReportedException extends RuntimeException {
    public NoShowAlreadyReportedException() {
        super("Les absents de ce match ont déjà été signalés.");
    }
}
