package ma.teamslot.match.application;

import java.time.Clock;
import java.util.UUID;
import ma.teamslot.events.Outbox;
import ma.teamslot.match.domain.Match;
import org.springframework.stereotype.Service;

/**
 * SCRUM-164 : défis entre équipes (docs/api/match.yaml, postChallenge et acceptChallenge).
 * Le rôle de capitaine vient de la projection des événements de team-service, jamais du corps de la requête.
 */
@Service
public class ChallengeService {

    static final String DEFI_PUBLIE = "match.challenge_posted";
    static final String DEFI_ACCEPTE = "match.challenge_accepted";
    static final String PRIVE = "PRIVATE";
    static final String PUBLIC = "PUBLIC";
    static final int LIMITE = 50;

    private final CompetitionRepository matches;
    private final TeamCaptains capitaines;
    private final Outbox outbox;
    private final Transactions transactions;
    private final Clock horloge;

    public ChallengeService(CompetitionRepository matches, TeamCaptains capitaines, Outbox outbox,
                            Transactions transactions, Clock horloge) {
        this.matches = matches;
        this.capitaines = capitaines;
        this.outbox = outbox;
        this.transactions = transactions;
        this.horloge = horloge;
    }

    /**
     * Ordre : 400 défi incohérent, 404 match introuvable, 403 pas organisateur, 403 pas capitaine de teamId,
     * 409 match commencé ou annulé, 409 défi déjà publié.
     */
    public Match publier(UUID appelant, UUID matchId, UUID equipe, String visibilite, UUID adversaire) {
        verifierCoherence(equipe, visibilite, adversaire);
        return transactions.executer(() -> {
            MatchCompetition match = matches.verrouiller(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
            if (!match.organisateur().equals(appelant)) {
                throw new NotMatchOrganizerException();
            }
            verifierCapitaine(equipe, appelant);
            verifierAVenir(match);
            if (match.defi() != null) {
                throw new ChallengeAlreadyPostedException();
            }
            matches.enregistrerDefi(matchId, new Defi(equipe, adversaire, visibilite, Defi.EN_ATTENTE));
            outbox.record(matchId, DEFI_PUBLIE,
                    new ChallengePostedData(matchId, equipe, adversaire, visibilite, match.debut()));
            return matches.match(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
        });
    }

    /**
     * Ordre : 404 match introuvable, 403 pas capitaine de teamId, 409 aucun défi en attente, 400 même équipe que
     * celle qui défie, 403 défi direct adressé à une autre équipe, 409 match commencé ou annulé.
     */
    public Match accepter(UUID appelant, UUID matchId, UUID equipe) {
        return transactions.executer(() -> {
            MatchCompetition match = matches.verrouiller(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
            verifierCapitaine(equipe, appelant);
            Defi defi = match.defi();
            if (defi == null || !defi.enAttente()) {
                throw new NoOpenChallengeException();
            }
            if (defi.teamId().equals(equipe)) {
                throw new InvalidChallengeException("Une équipe ne peut pas accepter son propre défi.");
            }
            if (PRIVE.equals(defi.visibility()) && !equipe.equals(defi.opponentTeamId())) {
                throw new ChallengeNotForYourTeamException();
            }
            verifierAVenir(match);
            matches.accepterDefi(matchId, equipe);
            outbox.record(matchId, DEFI_ACCEPTE, new ChallengeAcceptedData(matchId, defi.teamId(), equipe));
            return matches.match(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
        });
    }

    /**
     * Défis que l'appelant peut relever : publics ou adressés à l'une des équipes dont il est capitaine, jamais ceux
     * de ses propres équipes. Vide s'il n'est capitaine d'aucune équipe.
     */
    public java.util.List<DefiOuvert> aRelever(UUID appelant) {
        java.util.List<UUID> equipes = capitaines.equipesDe(appelant);
        if (equipes.isEmpty()) {
            return java.util.List.of();
        }
        return matches.defisOuverts(equipes, horloge.instant(), LIMITE).stream()
                .filter(d -> !equipes.contains(d.teamId())).toList();
    }

    private static void verifierCoherence(UUID equipe, String visibilite, UUID adversaire) {
        if (PRIVE.equals(visibilite)) {
            if (adversaire == null) {
                throw new InvalidChallengeException("Un défi direct (PRIVATE) doit indiquer l'équipe adverse.");
            }
            if (adversaire.equals(equipe)) {
                throw new InvalidChallengeException("Une équipe ne peut pas se défier elle-même.");
            }
        } else if (PUBLIC.equals(visibilite)) {
            if (adversaire != null) {
                throw new InvalidChallengeException("Un défi public ne désigne pas d'équipe adverse.");
            }
        } else {
            throw new InvalidChallengeException("Visibilité attendue : PRIVATE ou PUBLIC.");
        }
    }

    private void verifierCapitaine(UUID equipe, UUID appelant) {
        if (!capitaines.capitaine(equipe).map(appelant::equals).orElse(false)) {
            throw new NotTeamCaptainException();
        }
    }

    private void verifierAVenir(MatchCompetition match) {
        if (match.annule() || !match.debut().isAfter(horloge.instant())) {
            throw new MatchAlreadyStartedException();
        }
    }

    public record ChallengePostedData(UUID matchId, UUID teamId, UUID opponentTeamId, String visibility,
                                      java.time.Instant startsAt) {
    }

    public record ChallengeAcceptedData(UUID matchId, UUID teamId, UUID opponentTeamId) {
    }
}
