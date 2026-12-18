package ma.teamslot.match.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Port de sortie de SCRUM-164 et SCRUM-165 : défi, score et vote du MVP, dans le document du match. */
public interface CompetitionRepository {

    /**
     * Le match, verrouillé jusqu'à la fin de la transaction (version + 1, comme TeamSplitRepository) :
     * deux écritures simultanées sur le même match ne se mélangent jamais. Vide s'il n'existe pas.
     */
    Optional<MatchCompetition> verrouiller(UUID matchId);

    /** Le match en lecture seule, sans verrou ni changement de version (getCompetition). Vide s'il n'existe pas. */
    Optional<MatchCompetition> lire(UUID matchId);

    /** Pose le défi ; un défi public rend le match visible sur la carte (visibility = PUBLIC). */
    void enregistrerDefi(UUID matchId, Defi defi);

    /** Défi accepté : opponentTeamId posé, statut ACCEPTED, match TEAM_VS_TEAM. */
    void accepterDefi(UUID matchId, UUID equipeAdverse);

    /**
     * Défis en attente (POSTED) de matchs non annulés qui commencent après {@code apres} : tous les défis publics,
     * et les défis directs adressés à l'une des {@code equipes}. Triés par date du match ; au plus limite.
     */
    List<DefiOuvert> defisOuverts(java.util.Collection<UUID> equipes, Instant apres, int limite);

    void enregistrerResultat(UUID matchId, Resultat resultat);

    void ajouterVote(UUID matchId, UUID votant, UUID candidat);

    /** Matchs avec au moins un vote, vote non encore clos, et startsAt <= debutAuPlus ; au plus limite. */
    List<UUID> votesAClore(Instant debutAuPlus, int limite);

    void marquerMvpElu(UUID matchId);

    /** Participants absents signalés par l'organisateur (une seule fois par match). */
    void enregistrerAbsences(UUID matchId, List<UUID> participantIds);

    /** Le match tel que renvoyé par l'API (schéma Match). */
    Optional<ma.teamslot.match.domain.Match> match(UUID matchId);
}
