package ma.teamslot.match.adapter.in.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ma.teamslot.match.adapter.in.web.MatchController.MatchResponse;
import ma.teamslot.match.application.ChallengeService;
import ma.teamslot.match.application.CompetitionStateService;
import ma.teamslot.match.application.CompetitionStateService.EtatCompetition;
import ma.teamslot.match.application.MvpService;
import ma.teamslot.match.application.NoShowService;
import ma.teamslot.match.application.ResultService;
import ma.teamslot.match.application.Resultat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * SCRUM-164, SCRUM-165 et SCRUM-166 (docs/api/match.yaml) : postChallenge, acceptChallenge, submitResult, voteMvp,
 * reportNoShows, et getCompetition (lecture de l'après-match pour les écrans).
 * Identité de l'appelant : claim sub du JWT vérifié, jamais le corps de la requête.
 */
@RestController
@RequestMapping("/api/v1/matches/{matchId}")
public class CompetitionController {

    private final ChallengeService defis;
    private final ResultService resultats;
    private final MvpService mvp;
    private final NoShowService absences;
    private final CompetitionStateService etats;

    public CompetitionController(ChallengeService defis, ResultService resultats, MvpService mvp,
                                 NoShowService absences, CompetitionStateService etats) {
        this.defis = defis;
        this.resultats = resultats;
        this.mvp = mvp;
        this.absences = absences;
        this.etats = etats;
    }

    @GetMapping("/competition")
    public CompetitionResponse etat(@PathVariable UUID matchId, @AuthenticationPrincipal Jwt jeton) {
        return CompetitionResponse.de(matchId, etats.etat(Appelant.de(jeton), matchId));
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

    @PostMapping("/no-shows")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void absents(@PathVariable UUID matchId, @Valid @RequestBody NoShowRequest request,
                        @AuthenticationPrincipal Jwt jeton) {
        absences.signaler(Appelant.de(jeton), matchId, request.participantIds());
    }

    /** Au plus 30 : un match compte bien moins de participants. */
    public record NoShowRequest(@NotEmpty @Size(max = 30) List<@NotNull UUID> participantIds) {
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

    /** Défi du match : status POSTED (en attente) ou ACCEPTED ; opponentTeamId null pour un défi public en attente. */
    public record CompetitionChallenge(UUID teamId, UUID opponentTeamId, String visibility, String status) {
    }

    /** Score retenu : scoreA et scoreB sont null quand le score est contesté (DISPUTED). */
    public record CompetitionResult(Integer scoreA, Integer scoreB, String status) {
    }

    public record CompetitionResponse(UUID matchId, CompetitionResult result, boolean canSubmitResult,
                                      Instant voteOpensAt, Instant voteClosesAt, boolean voteOpen,
                                      boolean voteClosed, UUID myVoteParticipantId, boolean canVote,
                                      List<UUID> mvpParticipantIds, List<UUID> noShowParticipantIds,
                                      boolean canReportNoShows, CompetitionChallenge challenge,
                                      boolean canChallenge) {
        static CompetitionResponse de(UUID matchId, EtatCompetition e) {
            CompetitionResult r = e.resultat() == null ? null
                    : new CompetitionResult(e.resultat().scoreA(), e.resultat().scoreB(), e.resultat().statut());
            CompetitionChallenge d = e.defi() == null ? null : new CompetitionChallenge(e.defi().teamId(),
                    e.defi().opponentTeamId(), e.defi().visibility(), e.defi().statut());
            return new CompetitionResponse(matchId, r, e.peutSaisirScore(), e.ouvertureVote(), e.fermetureVote(),
                    e.voteOuvert(), e.voteClos(), e.maVoix(), e.peutVoter(), e.mvp(), e.absents(),
                    e.peutSignalerAbsents(), d, e.peutDefier());
        }
    }
}
