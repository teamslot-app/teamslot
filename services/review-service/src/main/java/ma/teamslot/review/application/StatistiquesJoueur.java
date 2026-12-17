package ma.teamslot.review.application;

import java.time.Instant;
import java.util.UUID;

/** Compteurs d'un joueur ; joueur inconnu = tout à zéro (jamais 404, pour ne pas révéler les comptes). */
public record StatistiquesJoueur(UUID userId, int matchesPlayed, int wins, int mvpCount, int noShowCount,
                                 Instant lastNoShowAt) {

    /** En dessous, le score n'est pas significatif : null (nouveau joueur). */
    static final int MATCHS_MIN_POUR_SCORE = 3;

    public static StatistiquesJoueur vide(UUID userId) {
        return new StatistiquesJoueur(userId, 0, 0, 0, 0, null);
    }

    /**
     * Fiabilité (ADR-006) : part des matchs où le joueur est venu, de 0 à 100, arrondie.
     * null tant que matchs joués + absences < 3.
     */
    public Integer reliabilityScore() {
        int total = matchesPlayed + noShowCount;
        if (total < MATCHS_MIN_POUR_SCORE) {
            return null;
        }
        return Math.round(100f * matchesPlayed / total);
    }
}
