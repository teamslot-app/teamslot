package ma.teamslot.match.application;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashSet;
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
import org.springframework.stereotype.Service;

/**
 * SCRUM-166 : l'organisateur signale les joueurs absents (docs/api/match.yaml, reportNoShows), une seule fois,
 * entre le début du match et 24 h après sa fin (même fenêtre que le vote du MVP), et avant que le score ne soit
 * confirmé : les absents ne comptent alors pas comme ayant joué. Publie match.no_show (comptes seulement).
 */
@Service
public class NoShowService {

    static final String EVENEMENT = "match.no_show";
    private static final Set<ParticipantStatus> JOUEURS = Set.of(ParticipantStatus.INVITED, ParticipantStatus.CONFIRMED);

    private final CompetitionRepository matches;
    private final Outbox outbox;
    private final Transactions transactions;
    private final Clock horloge;

    public NoShowService(CompetitionRepository matches, Outbox outbox, Transactions transactions, Clock horloge) {
        this.matches = matches;
        this.outbox = outbox;
        this.transactions = transactions;
        this.horloge = horloge;
    }

    /**
     * Ordre : 404 match introuvable, 403 pas l'organisateur, 409 hors fenêtre (annulé, pas commencé, plus de 24 h
     * après la fin, score déjà confirmé), 409 déjà signalé, 400 participant inconnu du match.
     */
    public void signaler(UUID appelant, UUID matchId, List<UUID> participantIds) {
        transactions.executer(() -> {
            MatchCompetition match = matches.verrouiller(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
            if (!match.organisateur().equals(appelant)) {
                throw new NoShowNotAllowedException();
            }
            Instant maintenant = horloge.instant();
            if (match.annule() || match.debut().isAfter(maintenant)
                    || !maintenant.isBefore(MvpService.finDuVote(match.debut()))
                    || (match.resultat() != null && match.resultat().confirme())) {
                throw new NoShowClosedException();
            }
            if (!match.absents().isEmpty()) {
                throw new NoShowAlreadyReportedException();
            }
            Map<UUID, Participant> joueurs = match.participants().stream().map(ParticipantAvecCote::participant)
                    .filter(p -> JOUEURS.contains(p.status()))
                    .collect(Collectors.toMap(Participant::id, Function.identity()));
            List<UUID> absents = List.copyOf(new LinkedHashSet<>(participantIds));
            if (absents.isEmpty() || !joueurs.keySet().containsAll(absents)) {
                throw new InvalidNoShowException();
            }
            List<UUID> comptes = absents.stream().map(id -> joueurs.get(id).userId()).filter(Objects::nonNull).toList();
            matches.enregistrerAbsences(matchId, absents);
            outbox.record(matchId, EVENEMENT, new NoShowData(matchId, comptes));
            return null;
        });
    }

    /** Catalogue : matchId, absentUserIds (comptes des absents ; jamais les surnoms des invités). */
    public record NoShowData(UUID matchId, List<UUID> absentUserIds) {
    }
}
