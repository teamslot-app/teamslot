package ma.teamslot.match.adapter.in.web;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ma.teamslot.match.application.ChallengeService;
import ma.teamslot.match.application.DefiOuvert;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * SCRUM-168 : GET /api/v1/matches/challenges, les défis que l'appelant peut relever (docs/api/match.yaml,
 * listOpenChallenges). Chemin fixe, prioritaire sur « /{id} », comme « /open ».
 */
@RestController
public class ChallengesController {

    private final ChallengeService defis;

    public ChallengesController(ChallengeService defis) {
        this.defis = defis;
    }

    @GetMapping("/api/v1/matches/challenges")
    public List<OpenChallengeResponse> aRelever(@AuthenticationPrincipal Jwt jeton) {
        return defis.aRelever(Appelant.de(jeton)).stream().map(OpenChallengeResponse::from).toList();
    }

    public record OpenChallengeResponse(UUID matchId, UUID teamId, UUID opponentTeamId, String visibility,
                                        Instant startsAt, UUID venueId) {
        static OpenChallengeResponse from(DefiOuvert d) {
            return new OpenChallengeResponse(d.matchId(), d.teamId(), d.opponentTeamId(), d.visibility(),
                    d.startsAt(), d.venueId());
        }
    }
}
