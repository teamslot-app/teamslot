package ma.teamslot.review.adapter.out.persistence;

import java.util.List;
import java.util.UUID;
import ma.teamslot.review.application.StatistiquesEquipe;
import ma.teamslot.review.application.TeamStatsStore;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Port TeamStatsStore sur PostgreSQL (V4__statistiques_equipes.sql). */
@Repository
public class JdbcTeamStatsStore implements TeamStatsStore {

    private final JdbcTemplate jdbc;

    public JdbcTeamStatsStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void ajouterMatch(UUID equipe, int marques, int encaisses) {
        int victoire = marques > encaisses ? 1 : 0;
        int nul = marques == encaisses ? 1 : 0;
        int defaite = marques < encaisses ? 1 : 0;
        jdbc.update("""
                INSERT INTO team_stats(team_id, matches_played, wins, draws, losses, goals_for, goals_against, updated_at)
                VALUES (?, 1, ?, ?, ?, ?, ?, now())
                ON CONFLICT (team_id) DO UPDATE SET matches_played = team_stats.matches_played + 1,
                  wins = team_stats.wins + EXCLUDED.wins, draws = team_stats.draws + EXCLUDED.draws,
                  losses = team_stats.losses + EXCLUDED.losses,
                  goals_for = team_stats.goals_for + EXCLUDED.goals_for,
                  goals_against = team_stats.goals_against + EXCLUDED.goals_against, updated_at = now()""",
                equipe, victoire, nul, defaite, marques, encaisses);
    }

    @Override
    public StatistiquesEquipe lire(UUID equipe) {
        List<StatistiquesEquipe> lignes = jdbc.query("""
                SELECT matches_played, wins, draws, losses, goals_for, goals_against FROM team_stats WHERE team_id = ?""",
                (rs, i) -> new StatistiquesEquipe(equipe, rs.getInt("matches_played"), rs.getInt("wins"),
                        rs.getInt("draws"), rs.getInt("losses"), rs.getInt("goals_for"), rs.getInt("goals_against")),
                equipe);
        return lignes.isEmpty() ? StatistiquesEquipe.vide(equipe) : lignes.getFirst();
    }
}
