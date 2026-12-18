package ma.teamslot.review.adapter.in.web;

import java.util.UUID;
import ma.teamslot.review.application.ReviewService;
import ma.teamslot.review.application.StatistiquesEquipe;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * SCRUM-169 (docs/api/review.yaml, getTeamStats) : bilan d'une équipe dans ses matchs entre équipes. Connexion
 * obligatoire, jamais en cache. Chemin /team-stats : /teams appartient à team-service sur la passerelle.
 */
@RestController
public class TeamStatsController {

    private final ReviewService service;

    public TeamStatsController(ReviewService service) {
        this.service = service;
    }

    @GetMapping("/api/v1/team-stats/{teamId}")
    public ResponseEntity<TeamStats> statsEquipe(@PathVariable UUID teamId) {
        StatistiquesEquipe s = service.lireEquipe(teamId);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new TeamStats(s.teamId(),
                s.matchesPlayed(), s.wins(), s.draws(), s.losses(), s.goalsFor(), s.goalsAgainst()));
    }

    public record TeamStats(UUID teamId, int matchesPlayed, int wins, int draws, int losses, int goalsFor,
                            int goalsAgainst) {
    }
}
