package ma.teamslot.match.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import ma.teamslot.events.Outbox;
import ma.teamslot.match.domain.Participant;
import ma.teamslot.match.domain.ParticipantStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * SCRUM-165 : vote du joueur du match (docs/api/match.yaml, voteMvp).
 * Participants avec compte (et l'organisateur) seulement ; une seule voix, pas pour soi-même ; un invité sans
 * compte peut être élu mais ne vote pas. Le vote s'ouvre au début du match et se clôt 24 h après sa fin ;
 * cloreLesVotes publie alors match.mvp_elected (ex æquo possibles).
 */
@Service
public class MvpService {

    static final String EVENEMENT = "match.mvp_elected";
    /** Durée d'un créneau (venue-service découpe des créneaux d'une heure). */
    static final Duration DUREE_MATCH = Duration.ofHours(1);
    static final Duration DUREE_VOTE = Duration.ofHours(24);
    static final int LOT = 50;
    private static final Set<ParticipantStatus> JOUEURS = Set.of(ParticipantStatus.INVITED, ParticipantStatus.CONFIRMED);
    private static final Logger LOG = LoggerFactory.getLogger(MvpService.class);

    private final CompetitionRepository matches;
    private final Outbox outbox;
    private final Transactions transactions;
    private final Clock horloge;

    public MvpService(CompetitionRepository matches, Outbox outbox, Transactions transactions, Clock horloge) {
        this.matches = matches;
        this.outbox = outbox;
        this.transactions = transactions;
        this.horloge = horloge;
    }

    static Instant finDuVote(Instant debut) {
        return debut.plus(DUREE_MATCH).plus(DUREE_VOTE);
    }

    /**
     * Ordre : 404 match introuvable, 403 pas participant avec compte, 409 vote fermé (annulé, pas commencé, clos),
     * 400 candidat inconnu ou soi-même, 409 déjà voté.
     */
    public void voter(UUID appelant, UUID matchId, UUID candidat) {
        transactions.executer(() -> {
            MatchCompetition match = matches.verrouiller(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
            if (!peutVoter(match, appelant)) {
                throw new MvpVoteNotAllowedException();
            }
            Instant maintenant = horloge.instant();
            if (match.annule() || match.mvpElu() || match.debut().isAfter(maintenant)
                    || !maintenant.isBefore(finDuVote(match.debut()))) {
                throw new MvpVoteClosedException();
            }
            Participant elu = joueurs(match).stream().filter(p -> p.id().equals(candidat)).findFirst()
                    .orElseThrow(() -> new InvalidMvpCandidateException("Ce joueur ne participe pas au match."));
            if (appelant.equals(elu.userId())) {
                throw new InvalidMvpCandidateException("On ne vote pas pour soi-même.");
            }
            if (match.votes().containsKey(appelant)) {
                throw new MvpAlreadyVotedException();
            }
            matches.ajouterVote(matchId, appelant, candidat);
            return null;
        });
    }

    /** Clôt les votes terminés (appelé par une tâche planifiée) ; renvoie le nombre de matchs clos. */
    public int cloreLesVotes() {
        Instant debutAuPlus = horloge.instant().minus(DUREE_MATCH).minus(DUREE_VOTE);
        int clos = 0;
        for (UUID matchId : matches.votesAClore(debutAuPlus, LOT)) {
            try {
                if (Boolean.TRUE.equals(transactions.executer(() -> clore(matchId)))) {
                    clos++;
                }
            } catch (RuntimeException e) {
                // Un match en erreur ne bloque pas les autres ; il sera repris au prochain passage.
                LOG.warn("Clôture du vote MVP impossible pour le match {}", matchId, e);
            }
        }
        return clos;
    }

    private boolean clore(UUID matchId) {
        MatchCompetition match = matches.verrouiller(matchId).orElse(null);
        if (match == null || match.mvpElu() || match.votes().isEmpty()) {
            return false;
        }
        Map<UUID, Long> voix = match.votes().values().stream()
                .collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
        long max = voix.values().stream().max(Comparator.naturalOrder()).orElse(0L);
        List<UUID> elus = voix.entrySet().stream().filter(e -> e.getValue() == max).map(Map.Entry::getKey)
                .sorted().toList();
        List<UUID> comptes = joueurs(match).stream().filter(p -> elus.contains(p.id())).map(Participant::userId)
                .filter(Objects::nonNull).toList();
        matches.marquerMvpElu(matchId);
        outbox.record(matchId, EVENEMENT, new MvpElectedData(matchId, elus, comptes));
        return true;
    }

    private static boolean peutVoter(MatchCompetition match, UUID appelant) {
        return match.organisateur().equals(appelant)
                || joueurs(match).stream().anyMatch(p -> appelant.equals(p.userId()));
    }

    private static List<Participant> joueurs(MatchCompetition match) {
        return match.participants().stream().map(ParticipantAvecCote::participant)
                .filter(p -> JOUEURS.contains(p.status())).toList();
    }

    /** participantIds (catalogue) ; userIds ajouté pour review-service (SCRUM-166) : comptes seulement, sans surnom. */
    public record MvpElectedData(UUID matchId, List<UUID> participantIds, List<UUID> userIds) {
    }
}
