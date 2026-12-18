package ma.teamslot.review.adapter.out.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.teamslot.review.application.PlayerStatsStore;
import ma.teamslot.review.application.StatistiquesJoueur;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Port PlayerStatsStore sur PostgreSQL (V1__review.sql, V3__victoires.sql). */
@Repository
public class JdbcPlayerStatsStore implements PlayerStatsStore {

    private final JdbcTemplate jdbc;

    public JdbcPlayerStatsStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean marquerCompte(UUID matchId, String nature) {
        return jdbc.update("INSERT INTO review_counted(match_id, nature) VALUES (?, ?) ON CONFLICT DO NOTHING",
                matchId, nature) == 1;
    }

    @Override
    public void ajouterMatchJoue(Collection<UUID> joueurs) {
        incrementer(joueurs, "matches_played");
    }

    @Override
    public void ajouterVictoire(Collection<UUID> joueurs) {
        incrementer(joueurs, "wins");
    }

    @Override
    public void ajouterMvp(Collection<UUID> joueurs) {
        incrementer(joueurs, "mvp_count");
    }

    @Override
    public void ajouterAbsence(Collection<UUID> joueurs, Instant le) {
        Timestamp date = Timestamp.from(le);
        for (UUID joueur : joueurs) {
            jdbc.update("""
                    INSERT INTO player_stats(user_id, no_show_count, last_no_show_at, updated_at) VALUES (?, 1, ?, now())
                    ON CONFLICT (user_id) DO UPDATE SET no_show_count = player_stats.no_show_count + 1,
                      last_no_show_at = GREATEST(player_stats.last_no_show_at, EXCLUDED.last_no_show_at),
                      updated_at = now()""", joueur, date);
        }
    }

    /** colonne est l'un des noms fixes ci-dessus, jamais une valeur reçue. */
    private void incrementer(Collection<UUID> joueurs, String colonne) {
        for (UUID joueur : joueurs) {
            jdbc.update("INSERT INTO player_stats(user_id, " + colonne + ", updated_at) VALUES (?, 1, now()) "
                    + "ON CONFLICT (user_id) DO UPDATE SET " + colonne + " = player_stats." + colonne
                    + " + 1, updated_at = now()", joueur);
        }
    }

    @Override
    public List<StatistiquesJoueur> lire(List<UUID> joueurs) {
        Map<UUID, StatistiquesJoueur> trouves = new HashMap<>();
        jdbc.query("SELECT user_id, matches_played, wins, mvp_count, no_show_count, last_no_show_at FROM player_stats "
                + "WHERE user_id = ANY(?)", rs -> {
                    UUID id = rs.getObject("user_id", UUID.class);
                    Timestamp absence = rs.getTimestamp("last_no_show_at");
                    trouves.put(id, new StatistiquesJoueur(id, rs.getInt("matches_played"), rs.getInt("wins"),
                            rs.getInt("mvp_count"),
                            rs.getInt("no_show_count"), absence == null ? null : absence.toInstant()));
                }, (Object) joueurs.toArray(new UUID[0]));
        return joueurs.stream().map(j -> trouves.getOrDefault(j, StatistiquesJoueur.vide(j))).toList();
    }
}
