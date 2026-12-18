package ma.teamslot.review.application;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;
import ma.teamslot.events.Outbox;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * SCRUM-166 : statistiques des joueurs, calculées seulement à partir des événements (aucune route ne les modifie).
 * Chaque fait est compté une fois par match (table review_counted), même si l'événement est rejoué.
 * Chaque joueur touché reçoit un player.stats_updated (clé userId).
 */
@Service
public class ReviewService {

    static final String MATCH_JOUE = "PLAYED";
    static final String MVP = "MVP";
    static final String ABSENCE = "NO_SHOW";
    static final String EVENEMENT = "player.stats_updated";
    /** Requête groupée : 20 joueurs au plus (review.yaml). */
    public static final int JOUEURS_MAX = 20;

    private final PlayerStatsStore store;
    private final TeamStatsStore equipes;
    private final Outbox outbox;

    public ReviewService(PlayerStatsStore store, TeamStatsStore equipes, Outbox outbox) {
        this.store = store;
        this.equipes = equipes;
        this.outbox = outbox;
    }

    /** gagnants : comptes du côté vainqueur (vide pour un match nul ou sans côtés), seulement parmi les joueurs. */
    @Transactional
    public void surMatchJoue(UUID matchId, List<UUID> joueurs, List<UUID> gagnants) {
        surMatchJoue(matchId, joueurs, gagnants, null);
    }

    /**
     * SCRUM-169 : score d'un match entre équipes (teamA côté A, teamB côté B), compté dans le même « match joué »
     * que les joueurs, donc une seule fois. null pour un match entre amis.
     */
    @Transactional
    public void surMatchJoue(UUID matchId, List<UUID> joueurs, List<UUID> gagnants, ScoreEquipes score) {
        if (store.marquerCompte(matchId, MATCH_JOUE)) {
            List<UUID> uniques = uniques(joueurs);
            store.ajouterMatchJoue(uniques);
            store.ajouterVictoire(uniques(gagnants).stream().filter(uniques::contains).toList());
            if (score != null && !score.teamA().equals(score.teamB())) {
                equipes.ajouterMatch(score.teamA(), score.scoreA(), score.scoreB());
                equipes.ajouterMatch(score.teamB(), score.scoreB(), score.scoreA());
            }
            publier(uniques);
        }
    }

    @Transactional(readOnly = true)
    public StatistiquesEquipe lireEquipe(UUID equipe) {
        return equipes.lire(equipe);
    }

    public record ScoreEquipes(UUID teamA, UUID teamB, int scoreA, int scoreB) {
    }

    @Transactional
    public void surMvp(UUID matchId, List<UUID> elus) {
        if (store.marquerCompte(matchId, MVP)) {
            List<UUID> uniques = uniques(elus);
            store.ajouterMvp(uniques);
            publier(uniques);
        }
    }

    @Transactional
    public void surAbsences(UUID matchId, List<UUID> absents, Instant le) {
        if (store.marquerCompte(matchId, ABSENCE)) {
            List<UUID> uniques = uniques(absents);
            store.ajouterAbsence(uniques, le);
            publier(uniques);
        }
    }

    @Transactional(readOnly = true)
    public StatistiquesJoueur lire(UUID joueur) {
        return store.lire(List.of(joueur)).getFirst();
    }

    /** Doublons ignorés, ordre de la demande gardé ; plus de 20 joueurs : IllegalArgumentException (400). */
    @Transactional(readOnly = true)
    public List<StatistiquesJoueur> lire(List<UUID> joueurs) {
        List<UUID> uniques = uniques(joueurs);
        if (uniques.isEmpty() || uniques.size() > JOUEURS_MAX) {
            throw new IllegalArgumentException("De 1 à " + JOUEURS_MAX + " joueurs par requête.");
        }
        return store.lire(uniques);
    }

    private void publier(List<UUID> joueurs) {
        for (StatistiquesJoueur s : store.lire(joueurs)) {
            outbox.record(s.userId(), EVENEMENT,
                    new StatsUpdatedData(s.userId(), s.matchesPlayed(), s.wins(), s.mvpCount(),
                            s.reliabilityScore()));
        }
    }

    private static List<UUID> uniques(List<UUID> ids) {
        return ids == null ? List.of() : List.copyOf(new LinkedHashSet<>(ids));
    }

    public record StatsUpdatedData(UUID userId, int matchesPlayed, int wins, int mvpCount, Integer reliabilityScore) {
    }
}
