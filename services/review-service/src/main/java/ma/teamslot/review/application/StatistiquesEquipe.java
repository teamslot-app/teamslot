package ma.teamslot.review.application;

import java.util.UUID;

/** SCRUM-169 : bilan d'une équipe dans ses matchs entre équipes (défis acceptés et joués). */
public record StatistiquesEquipe(UUID teamId, int matchesPlayed, int wins, int draws, int losses, int goalsFor,
                                 int goalsAgainst) {

    public static StatistiquesEquipe vide(UUID teamId) {
        return new StatistiquesEquipe(teamId, 0, 0, 0, 0, 0, 0);
    }
}
