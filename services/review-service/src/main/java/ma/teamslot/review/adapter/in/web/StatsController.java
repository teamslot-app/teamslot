package ma.teamslot.review.adapter.in.web;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ma.teamslot.review.application.ReviewService;
import ma.teamslot.review.application.StatistiquesJoueur;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * SCRUM-166 (docs/api/review.yaml) : getMyStats, getPlayerStats et getPlayersStats. Connexion obligatoire,
 * réponses jamais mises en cache ; le détail des absences n'est visible que par le joueur lui-même.
 * « /players/me/stats » et « /players/stats » sont des chemins fixes : Spring les préfère à « /{userId}/stats ».
 */
@RestController
@RequestMapping("/api/v1/players")
public class StatsController {

    private final ReviewService service;

    public StatsController(ReviewService service) {
        this.service = service;
    }

    @GetMapping("/me/stats")
    public ResponseEntity<MyPlayerStats> mesStats(@AuthenticationPrincipal Jwt jeton) {
        StatistiquesJoueur s = service.lire(appelant(jeton));
        return prive(new MyPlayerStats(s.userId(), s.matchesPlayed(), s.wins(), s.mvpCount(), s.reliabilityScore(),
                s.noShowCount(), s.lastNoShowAt()));
    }

    @GetMapping("/{userId}/stats")
    public ResponseEntity<PlayerStats> statsDe(@PathVariable UUID userId) {
        return prive(PlayerStats.de(service.lire(userId)));
    }

    @GetMapping("/stats")
    public ResponseEntity<PlayersStats> statsDePlusieurs(@RequestParam("userIds") List<UUID> userIds) {
        return prive(new PlayersStats(service.lire(userIds).stream().map(PlayerStats::de).toList()));
    }

    private static UUID appelant(Jwt jeton) {
        return UUID.fromString(jeton.getSubject());
    }

    private static <T> ResponseEntity<T> prive(T corps) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corps);
    }

    public record PlayerStats(UUID userId, int matchesPlayed, int wins, int mvpCount, Integer reliabilityScore) {
        static PlayerStats de(StatistiquesJoueur s) {
            return new PlayerStats(s.userId(), s.matchesPlayed(), s.wins(), s.mvpCount(), s.reliabilityScore());
        }
    }

    public record MyPlayerStats(UUID userId, int matchesPlayed, int wins, int mvpCount, Integer reliabilityScore,
                                int noShowCount, Instant lastNoShowAt) {
    }

    public record PlayersStats(List<PlayerStats> items) {
    }
}
