package ma.teamslot.match.application;

import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.teamslot.events.Outbox;
import org.springframework.stereotype.Service;

/**
 * SCRUM-165 : saisie du score (docs/api/match.yaml, submitResult).
 * Match entre amis : l'organisateur saisit, le score est confirmé tout de suite.
 * Défi entre équipes : chaque capitaine saisit ; scores identiques -> CONFIRMED, différents -> DISPUTED
 * (un capitaine peut corriger sa saisie tant que le score n'est pas confirmé).
 */
@Service
public class ResultService {

    static final String SAISI = "match.result_submitted";
    static final String CONFIRME = "match.result_confirmed";
    static final String CONTESTE = "match.result_disputed";
    static final String COTE_ORGANISATEUR = "ORGANISATEUR";

    private final CompetitionRepository matches;
    private final TeamCaptains capitaines;
    private final Outbox outbox;
    private final Transactions transactions;
    private final Clock horloge;

    public ResultService(CompetitionRepository matches, TeamCaptains capitaines, Outbox outbox,
                         Transactions transactions, Clock horloge) {
        this.matches = matches;
        this.capitaines = capitaines;
        this.outbox = outbox;
        this.transactions = transactions;
        this.horloge = horloge;
    }

    /** Ordre : 404 match introuvable, 403 appelant non autorisé, 409 match annulé ou pas commencé, 409 déjà confirmé. */
    public Resultat saisir(UUID appelant, UUID matchId, int scoreA, int scoreB) {
        return transactions.executer(() -> {
            MatchCompetition match = matches.verrouiller(matchId).orElseThrow(() -> new MatchNotFoundException(matchId));
            String cote = cote(match, appelant);
            if (match.annule() || match.debut().isAfter(horloge.instant())) {
                throw new MatchNotStartedException();
            }
            Resultat avant = match.resultat();
            if (avant != null && avant.confirme()) {
                throw new ResultAlreadyConfirmedException();
            }
            Resultat.Saisie saisie = new Resultat.Saisie(scoreA, scoreB, appelant);
            Map<String, Resultat.Saisie> saisies = new HashMap<>(avant == null ? Map.of() : avant.saisies());
            saisies.put(cote, saisie);
            Resultat apres = calculer(match, saisies, saisie);
            matches.enregistrerResultat(matchId, apres);
            outbox.record(matchId, SAISI, new ResultSubmittedData(matchId, scoreA, scoreB, appelant));
            if (apres.confirme()) {
                outbox.record(matchId, CONFIRME, ResultConfirmedData.de(match, apres, capitaines));
            } else if (Resultat.CONTESTE.equals(apres.statut())) {
                outbox.record(matchId, CONTESTE, new ResultDisputedData(matchId));
            }
            return apres;
        });
    }

    private String cote(MatchCompetition match, UUID appelant) {
        if (!match.entreEquipes()) {
            if (!match.organisateur().equals(appelant)) {
                throw new ResultNotAllowedException();
            }
            return COTE_ORGANISATEUR;
        }
        if (estCapitaine(match.defi().teamId(), appelant)) {
            return "A";
        }
        if (estCapitaine(match.defi().opponentTeamId(), appelant)) {
            return "B";
        }
        throw new ResultNotAllowedException();
    }

    private boolean estCapitaine(UUID equipe, UUID appelant) {
        return capitaines.capitaine(equipe).map(appelant::equals).orElse(false);
    }

    private static Resultat calculer(MatchCompetition match, Map<String, Resultat.Saisie> saisies,
                                     Resultat.Saisie derniere) {
        if (!match.entreEquipes()) {
            return new Resultat(Resultat.CONFIRME, derniere.scoreA(), derniere.scoreB(), saisies);
        }
        Resultat.Saisie a = saisies.get("A");
        Resultat.Saisie b = saisies.get("B");
        if (a == null || b == null) {
            return new Resultat(Resultat.SAISI, derniere.scoreA(), derniere.scoreB(), saisies);
        }
        if (a.memeScore(b)) {
            return new Resultat(Resultat.CONFIRME, a.scoreA(), a.scoreB(), saisies);
        }
        return new Resultat(Resultat.CONTESTE, null, null, saisies);
    }

    public record ResultSubmittedData(UUID matchId, int scoreA, int scoreB, UUID submittedBy) {
    }

    public record ResultDisputedData(UUID matchId) {
    }

    /**
     * matchId, scoreA, scoreB (catalogue) ; ajoutés pour review-service (SCRUM-166) : kind, userIds (comptes qui
     * ont joué : l'organisateur et les participants INVITED ou CONFIRMED), sideA et sideB (comptes de chaque côté
     * d'après le tirage SCRUM-61 ; dans un défi, d'après l'équipe dont chacun est membre), sans les absents signalés. Jamais les surnoms des invités. SCRUM-169 : teamA
     * (équipe qui a lancé le défi) et teamB (équipe qui l'a accepté) pour un match entre équipes, null sinon.
     */
    public record ResultConfirmedData(UUID matchId, int scoreA, int scoreB, String kind, List<UUID> userIds,
                                      List<UUID> sideA, List<UUID> sideB, UUID teamA, UUID teamB) {
        static ResultConfirmedData de(MatchCompetition match, Resultat r, TeamCaptains equipes) {
            if (!match.entreEquipes()) {
                return new ResultConfirmedData(match.id(), r.scoreA(), r.scoreB(), match.kind(), joueurs(match),
                        comptes(match, "A"), comptes(match, "B"), null, null);
            }
            // Défi : le côté A est l'équipe qui a lancé le défi (score A), le côté B celle qui l'a relevé. Chaque
            // joueur du match est rangé d'après l'équipe dont il est membre, pas d'après le tirage au sort.
            UUID teamA = match.defi().teamId();
            UUID teamB = match.defi().opponentTeamId();
            List<UUID> joueurs = joueurs(match);
            java.util.Set<UUID> membresA = equipes.membres(teamA);
            java.util.Set<UUID> membresB = equipes.membres(teamB);
            return new ResultConfirmedData(match.id(), r.scoreA(), r.scoreB(), match.kind(), joueurs,
                    joueurs.stream().filter(membresA::contains).toList(),
                    joueurs.stream().filter(membresB::contains).toList(), teamA, teamB);
        }

        private static List<UUID> joueurs(MatchCompetition match) {
            java.util.LinkedHashSet<UUID> comptes = new java.util.LinkedHashSet<>();
            comptes.add(match.organisateur());
            match.participants().stream()
                    .filter(p -> !match.absents().contains(p.participant().id()))
                    .filter(p -> p.participant().userId() != null && (p.participant().status()
                            == ma.teamslot.match.domain.ParticipantStatus.INVITED || p.participant().status()
                            == ma.teamslot.match.domain.ParticipantStatus.CONFIRMED))
                    .forEach(p -> comptes.add(p.participant().userId()));
            return List.copyOf(comptes);
        }

        private static List<UUID> comptes(MatchCompetition match, String cote) {
            return match.participants().stream()
                    .filter(p -> cote.equals(p.side()) && p.participant().userId() != null)
                    .filter(p -> !match.absents().contains(p.participant().id()))
                    .map(p -> p.participant().userId())
                    .toList();
        }
    }
}
