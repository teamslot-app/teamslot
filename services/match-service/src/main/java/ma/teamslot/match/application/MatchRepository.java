package ma.teamslot.match.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.match.domain.Match;

public interface MatchRepository {
    void save(Match match);

    Optional<SearchSnapshot> searchSnapshot(UUID matchId);

    /**
     * SCRUM-62 : PENDING_PAYMENT -> CONFIRMED (version + 1).
     * @return true si le match a change, false s'il n'existe pas ou n'attendait plus le paiement.
     */
    boolean confirmer(UUID matchId);

    /** SCRUM-76 : organisateur et statut du match, vide s'il n'existe pas. */
    Optional<MatchPourAnnulation> pourAnnulation(UUID matchId);

    /**
     * SCRUM-76 : PENDING_PAYMENT ou CONFIRMED -> CANCELLED (version + 1), en une écriture conditionnelle.
     * @return true si le match a été annulé, false s'il n'était plus annulable.
     */
    boolean annuler(UUID matchId);

    /** SCRUM-78 : organisateur, statut, capacité, joueurs inscrits et version ; vide si le match n'existe pas. */
    Optional<MatchPourPlaces> pourPlaces(UUID matchId);

    /**
     * SCRUM-78 : fixe openSpots (version + 1), en une écriture conditionnelle sur l'organisateur,
     * un statut PENDING_PAYMENT ou CONFIRMED et la version lue par pourPlaces.
     * @return le match après l'écriture, vide si la condition n'est plus vraie (rien n'a été écrit).
     */
    Optional<Match> ouvrirPlaces(UUID matchId, UUID organisateur, long version, int openSpots);

    /**
     * SCRUM-118 : matchs PENDING_PAYMENT ou CONFIRMED avec openSpots > 0 et depuis <= startsAt < jusqua,
     * par heure de début, au plus limite.
     */
    List<MatchOuvert> ouverts(Instant depuis, Instant jusqua, int limite);

    /**
     * SCRUM-77 : matchs dont appelant est l'organisateur ou un participant avec compte (INVITED ou CONFIRMED),
     * avec startsAt > depuis, tous statuts (annulés compris), par heure de début, au plus limite.
     */
    List<Match> mesMatchs(UUID appelant, Instant depuis, int limite);

    /**
     * SCRUM-165 : mêmes matchs, avec startsAt <= maintenant, sans les annulés ni ceux jamais payés,
     * du plus récent au plus ancien, au plus limite.
     */
    List<Match> mesMatchsJoues(UUID appelant, Instant maintenant, int limite);

    /**
     * SCRUM-77 : le match si appelant en est l'organisateur ou un participant avec compte (INVITED ou CONFIRMED) ;
     * vide si le match n'existe pas OU si appelant n'y participe pas (les deux cas donnent la même réponse).
     */
    Optional<Match> pourParticipant(UUID matchId, UUID appelant);
}
