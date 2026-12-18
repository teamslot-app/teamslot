package ma.teamslot.match.application;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import ma.teamslot.match.domain.Participant;
import ma.teamslot.match.domain.ParticipantStatus;
import org.springframework.stereotype.Service;

/**
 * Lecture de l'après-match pour les écrans (docs/api/match.yaml, getCompetition) : score retenu, vote du MVP et
 * absents, et ce que l'appelant peut encore faire. Réservé à l'organisateur et aux participants avec compte.
 * Ne révèle jamais qui a voté pour qui : seulement la voix de l'appelant, et les élus une fois le vote clos.
 */
@Service
public class CompetitionStateService {

    private static final Set<ParticipantStatus> JOUEURS = Set.of(ParticipantStatus.INVITED, ParticipantStatus.CONFIRMED);

    private final CompetitionRepository matches;
    private final TeamCaptains capitaines;
    private final Clock horloge;

    public CompetitionStateService(CompetitionRepository matches, TeamCaptains capitaines, Clock horloge) {
        this.matches = matches;
        this.capitaines = capitaines;
        this.horloge = horloge;
    }

    /** Ordre : 404 match introuvable, 403 ni organisateur ni participant avec compte. */
    public EtatCompetition etat(UUID appelant, UUID matchId) {
        MatchCompetition match = matches.lire(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
        boolean organisateur = match.organisateur().equals(appelant);
        List<Participant> joueurs = match.participants().stream().map(ParticipantAvecCote::participant)
                .filter(p -> JOUEURS.contains(p.status())).toList();
        if (!organisateur && joueurs.stream().noneMatch(p -> appelant.equals(p.userId()))) {
            throw new NotAParticipantException();
        }
        Instant maintenant = horloge.instant();
        Instant ouverture = match.debut();
        Instant fermeture = MvpService.finDuVote(match.debut());
        boolean commence = !match.annule() && !ouverture.isAfter(maintenant);
        boolean dansLaFenetre = commence && maintenant.isBefore(fermeture);
        Resultat resultat = match.resultat();
        boolean scoreConfirme = resultat != null && resultat.confirme();

        boolean voteOuvert = dansLaFenetre && !match.mvpElu();
        UUID maVoix = match.votes().get(appelant);
        return new EtatCompetition(
                resultat,
                commence && !scoreConfirme && peutSaisir(match, appelant),
                ouverture,
                fermeture,
                voteOuvert,
                match.mvpElu(),
                maVoix,
                voteOuvert && maVoix == null,
                match.mvpElu() ? elus(match.votes()) : List.of(),
                match.absents(),
                organisateur && dansLaFenetre && !scoreConfirme && match.absents().isEmpty(),
                match.defi(),
                organisateur && !commence && !match.annule() && match.defi() == null
                        && !capitaines.equipesDe(appelant).isEmpty());
    }

    private boolean peutSaisir(MatchCompetition match, UUID appelant) {
        if (!match.entreEquipes()) {
            return match.organisateur().equals(appelant);
        }
        return estCapitaine(match.defi().teamId(), appelant) || estCapitaine(match.defi().opponentTeamId(), appelant);
    }

    private boolean estCapitaine(UUID equipe, UUID appelant) {
        return equipe != null && capitaines.capitaine(equipe).map(appelant::equals).orElse(false);
    }

    /** Même calcul que la clôture du vote (MvpService) : les plus de voix, ex æquo compris. */
    private static List<UUID> elus(Map<UUID, UUID> votes) {
        Map<UUID, Long> voix = votes.values().stream()
                .collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
        long max = voix.values().stream().max(Comparator.naturalOrder()).orElse(0L);
        return voix.entrySet().stream().filter(e -> e.getValue() == max).map(Map.Entry::getKey).sorted().toList();
    }

    /**
     * resultat : null tant qu'aucun score n'est saisi. maVoix : participant choisi par l'appelant, ou null.
     * mvp : participants élus, vide tant que le vote n'est pas clos. defi : null sans défi. peutDefier : organisateur,
     * capitaine d'au moins une équipe, match à venir et sans défi.
     */
    public record EtatCompetition(Resultat resultat, boolean peutSaisirScore, Instant ouvertureVote,
                                  Instant fermetureVote, boolean voteOuvert, boolean voteClos, UUID maVoix,
                                  boolean peutVoter, List<UUID> mvp, List<UUID> absents,
                                  boolean peutSignalerAbsents, Defi defi, boolean peutDefier) {
    }
}
