package ma.teamslot.match.adapter.in.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import ma.teamslot.match.adapter.in.web.MatchController.MatchResponse;
import ma.teamslot.match.application.ChallengeService;
import ma.teamslot.match.application.MvpService;
import ma.teamslot.match.application.ResultService;
import ma.teamslot.match.application.Resultat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * SCRUM-164 et SCRUM-165 (docs/api/match.yaml) : postChallenge, acceptChallenge, submitResult et voteMvp.
 * Identité de l'appelant : claim sub du JWT vérifié, jamais le corps de la requête.
 */
@RestController
@RequestMapping("/api/v1/matches/{matchId}")
public class CompetitionController {

    private final ChallengeService defis;
    private final ResultService resultats;
    private final MvpService mvp;

    public CompetitionController(ChallengeService defis, ResultService resultats, MvpService mvp) {
        this.defis = defis;
        this.resultats = resultats;
        this.mvp = mvp;
    }

    @PostMapping("/challenge")
    public MatchResponse publier(@PathVariable UUID matchId, @Valid @RequestBody ChallengeRequest request,
                                 @AuthenticationPrincipal Jwt jeton) {
        return MatchResponse.from(defis.publier(Appelant.de(jeton), matchId, request.teamId(), request.visibility(),
                request.opponentTeamId()));
    }

    @PostMapping("/challenge/accept")
    public MatchResponse accepter(@PathVariable UUID matchId, @Valid @RequestBody AcceptChallengeRequest request,
                                  @AuthenticationPrincipal Jwt jeton) {
        return MatchResponse.from(defis.accepter(Appelant.de(jeton), matchId, request.teamId()));
    }

    @PostMapping("/result")
    public ResultResponse score(@PathVariable UUID matchId, @Valid @RequestBody ResultRequest request,
                                @AuthenticationPrincipal Jwt jeton) {
        Resultat r = resultats.saisir(Appelant.de(jeton), matchId, request.scoreA(), request.scoreB());
        // Score contesté : on renvoie la saisie de l'appelant, le score retenu reste vide.
        int scoreA = r.scoreA() != null ? r.scoreA() : request.scoreA();
        int scoreB = r.scoreB() != null ? r.scoreB() : request.scoreB();
        return new ResultResponse(matchId, scoreA, scoreB, r.statut());
    }

    @PostMapping("/mvp-votes")
    @ResponseStatus(HttpStatus.CREATED)
    public void voter(@PathVariable UUID matchId, @Valid @RequestBody MvpVoteRequest request,
                      @AuthenticationPrincipal Jwt jeton) {
        mvp.voter(Appelant.de(jeton), matchId, request.candidateParticipantId());
    }

    public record ChallengeRequest(@NotNull UUID teamId, @NotNull String visibility, UUID opponentTeamId) {
    }

    public record AcceptChallengeRequest(@NotNull UUID teamId) {
    }

    /** Bornes : un score de foot à 5 au-delà de 99 est une erreur de saisie. */
    public record ResultRequest(@NotNull @Min(0) @Max(99) Integer scoreA, @NotNull @Min(0) @Max(99) Integer scoreB) {
    }

    public record MvpVoteRequest(@NotNull UUID candidateParticipantId) {
    }

    public record ResultResponse(UUID matchId, int scoreA, int scoreB, String status) {
    }
}
