package ma.teamslot.match.adapter.in.web;

import java.net.URI;
import ma.teamslot.match.application.CallerNotAuthenticatedException;
import ma.teamslot.match.application.ChallengeAlreadyPostedException;
import ma.teamslot.match.application.ChallengeNotForYourTeamException;
import ma.teamslot.match.application.InvalidChallengeException;
import ma.teamslot.match.application.InvalidMvpCandidateException;
import ma.teamslot.match.application.MatchAlreadyStartedException;
import ma.teamslot.match.application.MatchNotStartedException;
import ma.teamslot.match.application.MvpAlreadyVotedException;
import ma.teamslot.match.application.MvpVoteClosedException;
import ma.teamslot.match.application.MvpVoteNotAllowedException;
import ma.teamslot.match.application.InvalidNoShowException;
import ma.teamslot.match.application.NoOpenChallengeException;
import ma.teamslot.match.application.NoShowAlreadyReportedException;
import ma.teamslot.match.application.NoShowClosedException;
import ma.teamslot.match.application.NoShowNotAllowedException;
import ma.teamslot.match.application.NotTeamCaptainException;
import ma.teamslot.match.application.ResultAlreadyConfirmedException;
import ma.teamslot.match.application.ResultNotAllowedException;
import ma.teamslot.match.application.InvalidOpenSpotsException;
import ma.teamslot.match.application.JoinAlreadyRequestedException;
import ma.teamslot.match.application.JoinRequestNotFoundException;
import ma.teamslot.match.application.NoOpenSpotsException;
import ma.teamslot.match.application.MatchChangedException;
import ma.teamslot.match.application.MatchNotConfirmedException;
import ma.teamslot.match.application.NotAParticipantException;
import ma.teamslot.match.application.NotEnoughPlayersException;
import ma.teamslot.match.application.UnknownStrategyException;
import ma.teamslot.match.application.MatchClosedException;
import ma.teamslot.match.application.MatchNotCancellableException;
import ma.teamslot.match.application.MatchNotFoundException;
import ma.teamslot.match.application.NotMatchOrganizerException;
import ma.teamslot.match.application.ParticipantAlreadyAddedException;
import ma.teamslot.match.application.SlotAlreadyReservedException;
import ma.teamslot.match.application.SlotAlreadyStartedException;
import ma.teamslot.match.application.SlotNotFoundException;
import ma.teamslot.match.application.VenueUnavailableException;
import ma.teamslot.match.domain.InvalidParticipantException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** Erreurs au format Problem Details (RFC 9457), même style que identity-service. */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(CallerNotAuthenticatedException.class)
    ProblemDetail nonAuthentifie(CallerNotAuthenticatedException ex) {
        return problem(HttpStatus.UNAUTHORIZED, "unauthenticated", "Authentification requise",
                "Authentification requise.");
    }

    @ExceptionHandler(SlotNotFoundException.class)
    ProblemDetail creneauIntrouvable(SlotNotFoundException ex) {
        return problem(HttpStatus.NOT_FOUND, "slot-not-found", "Créneau introuvable",
                "Ce créneau n'existe pas.");
    }

    @ExceptionHandler(SlotAlreadyReservedException.class)
    ProblemDetail creneauPris(SlotAlreadyReservedException ex) {
        return problem(HttpStatus.CONFLICT, "slot-already-reserved", "Créneau déjà réservé",
                "Ce créneau est déjà réservé.");
    }

    /** SCRUM-97 : même code 409, mais un type et un message propres. */
    @ExceptionHandler(SlotAlreadyStartedException.class)
    ProblemDetail creneauCommence(SlotAlreadyStartedException ex) {
        return problem(HttpStatus.CONFLICT, "slot-already-started", "Créneau déjà commencé",
                "Ce créneau a déjà commencé : choisis un créneau à venir.");
    }

    @ExceptionHandler(VenueUnavailableException.class)
    ProblemDetail venueIndisponible(VenueUnavailableException ex) {
        log.warn("venue-service indisponible : {}", ex.getMessage());
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "venue-unavailable", "Service indisponible",
                "Le service des terrains est momentanément indisponible.");
    }

    @ExceptionHandler(MatchNotFoundException.class)
    ProblemDetail matchIntrouvable(MatchNotFoundException ex) {
        return problem(HttpStatus.NOT_FOUND, "match-not-found", "Match introuvable",
                "Ce match n'existe pas.");
    }

    @ExceptionHandler(NotMatchOrganizerException.class)
    ProblemDetail pasOrganisateur(NotMatchOrganizerException ex) {
        return problem(HttpStatus.FORBIDDEN, "not-match-organizer", "Action réservée à l'organisateur",
                "Cette action est réservée à l'organisateur du match.");
    }

    @ExceptionHandler(ParticipantAlreadyAddedException.class)
    ProblemDetail dejaParticipant(ParticipantAlreadyAddedException ex) {
        String detail = switch (ex.raison()) {
            case COMPTE -> "Ce compte participe déjà au match.";
            case SURNOM -> "Ce surnom est déjà utilisé dans ce match : choisis-en un autre (par exemple « Yassir 2 »).";
            case ORGANISATEUR -> "L'organisateur fait déjà partie du match.";
        };
        return problem(HttpStatus.CONFLICT, "participant-already-added", "Déjà participant", detail);
    }

    @ExceptionHandler(MatchNotCancellableException.class)
    ProblemDetail nonAnnulable(MatchNotCancellableException ex) {
        return problem(HttpStatus.CONFLICT, "match-not-cancellable", "Match non annulable",
                "Un match joué, terminé ou déjà annulé ne peut pas être annulé.");
    }

    @ExceptionHandler(MatchClosedException.class)
    ProblemDetail matchFerme(MatchClosedException ex) {
        return problem(HttpStatus.CONFLICT, "match-closed", "Match fermé",
                "Ce match n'accepte plus de participants.");
    }

    /** SCRUM-78 : le détail donne le maximum accepté, jamais la valeur envoyée. */
    @ExceptionHandler(InvalidOpenSpotsException.class)
    ProblemDetail placesRefusees(InvalidOpenSpotsException ex) {
        String detail = ex.placesPossibles() == 0
                ? "Le match est déjà complet : aucune place à ouvrir."
                : "Tu peux ouvrir de 1 à " + ex.placesPossibles() + " places pour ce match.";
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "invalid-open-spots", "Nombre de places refusé",
                detail);
        problem.setProperty("maxOpenSpots", ex.placesPossibles());
        return problem;
    }

    @ExceptionHandler(NoOpenSpotsException.class)
    ProblemDetail plusDePlace(NoOpenSpotsException ex) {
        return problem(HttpStatus.CONFLICT, "no-open-spots", "Match complet",
                "Ce match n'a plus de place ouverte.");
    }

    @ExceptionHandler(JoinAlreadyRequestedException.class)
    ProblemDetail dejaDemande(JoinAlreadyRequestedException ex) {
        return problem(HttpStatus.CONFLICT, "join-already-requested", "Demande déjà envoyée",
                "Tu as déjà demandé à rejoindre ce match : l'organisateur doit répondre.");
    }

    @ExceptionHandler(JoinRequestNotFoundException.class)
    ProblemDetail demandeIntrouvable(JoinRequestNotFoundException ex) {
        return problem(HttpStatus.NOT_FOUND, "join-request-not-found", "Demande introuvable",
                "Ce joueur n'a pas de demande en attente pour ce match.");
    }

    @ExceptionHandler(MatchChangedException.class)
    ProblemDetail matchModifie(MatchChangedException ex) {
        return problem(HttpStatus.CONFLICT, "match-changed", "Match modifié",
                "Le match vient d'être modifié : recharge la page et réessaie.");
    }

    /** Message de la règle du domaine : il ne contient jamais la valeur envoyée. */
    @ExceptionHandler(InvalidParticipantException.class)
    ProblemDetail participantInvalide(InvalidParticipantException ex) {
        return problem(HttpStatus.BAD_REQUEST, "invalid-participant", "Participant invalide",
                ex.getMessage());
    }

    @ExceptionHandler(UnknownStrategyException.class)
    ProblemDetail strategieInconnue(UnknownStrategyException ex) {
        return problem(HttpStatus.BAD_REQUEST, "unknown-strategy", "Stratégie inconnue", ex.getMessage());
    }

    @ExceptionHandler(MatchNotConfirmedException.class)
    ProblemDetail matchPasConfirme(MatchNotConfirmedException ex) {
        return problem(HttpStatus.CONFLICT, "match-not-confirmed", "Match non confirmé",
                "Le match doit être confirmé (paiement effectué ou accepté sur place) avant la répartition.");
    }

    @ExceptionHandler(NotEnoughPlayersException.class)
    ProblemDetail pasAssezDeJoueurs(NotEnoughPlayersException ex) {
        return problem(HttpStatus.CONFLICT, "not-enough-players", "Pas assez de joueurs",
                "Il faut au moins deux joueurs pour répartir les équipes.");
    }

    @ExceptionHandler(NotAParticipantException.class)
    ProblemDetail pasParticipant(NotAParticipantException ex) {
        return problem(HttpStatus.FORBIDDEN, "not-a-participant", "Accès réservé aux participants",
                "Seuls l'organisateur et les participants du match peuvent voir cette liste.");
    }

    // SCRUM-164 : défis entre équipes

    @ExceptionHandler(NotTeamCaptainException.class)
    ProblemDetail pasCapitaine(NotTeamCaptainException ex) {
        return problem(HttpStatus.FORBIDDEN, "not-team-captain", "Action réservée au capitaine", ex.getMessage());
    }

    @ExceptionHandler(ChallengeNotForYourTeamException.class)
    ProblemDetail defiPourUneAutreEquipe(ChallengeNotForYourTeamException ex) {
        return problem(HttpStatus.FORBIDDEN, "challenge-not-for-your-team", "Défi adressé à une autre équipe",
                ex.getMessage());
    }

    @ExceptionHandler(InvalidChallengeException.class)
    ProblemDetail defiInvalide(InvalidChallengeException ex) {
        return problem(HttpStatus.BAD_REQUEST, "invalid-challenge", "Défi invalide", ex.getMessage());
    }

    @ExceptionHandler(ChallengeAlreadyPostedException.class)
    ProblemDetail defiDejaPublie(ChallengeAlreadyPostedException ex) {
        return problem(HttpStatus.CONFLICT, "challenge-already-posted", "Défi déjà publié", ex.getMessage());
    }

    @ExceptionHandler(NoOpenChallengeException.class)
    ProblemDetail aucunDefi(NoOpenChallengeException ex) {
        return problem(HttpStatus.CONFLICT, "no-open-challenge", "Aucun défi en attente", ex.getMessage());
    }

    @ExceptionHandler(MatchAlreadyStartedException.class)
    ProblemDetail matchCommence(MatchAlreadyStartedException ex) {
        return problem(HttpStatus.CONFLICT, "match-already-started", "Match commencé",
                "Le match a déjà commencé ou a été annulé : le défi n'est plus possible.");
    }

    // SCRUM-165 : score et vote du MVP

    @ExceptionHandler(ResultNotAllowedException.class)
    ProblemDetail scoreRefuse(ResultNotAllowedException ex) {
        return problem(HttpStatus.FORBIDDEN, "result-not-allowed", "Saisie du score refusée", ex.getMessage());
    }

    @ExceptionHandler(MatchNotStartedException.class)
    ProblemDetail matchPasCommence(MatchNotStartedException ex) {
        return problem(HttpStatus.CONFLICT, "match-not-started", "Match pas commencé",
                "Le score se saisit une fois le match commencé (et jamais pour un match annulé).");
    }

    @ExceptionHandler(ResultAlreadyConfirmedException.class)
    ProblemDetail scoreDejaConfirme(ResultAlreadyConfirmedException ex) {
        return problem(HttpStatus.CONFLICT, "result-already-confirmed", "Score déjà confirmé", ex.getMessage());
    }

    @ExceptionHandler(MvpVoteNotAllowedException.class)
    ProblemDetail voteRefuse(MvpVoteNotAllowedException ex) {
        return problem(HttpStatus.FORBIDDEN, "mvp-vote-not-allowed", "Vote réservé aux participants", ex.getMessage());
    }

    @ExceptionHandler(MvpVoteClosedException.class)
    ProblemDetail voteFerme(MvpVoteClosedException ex) {
        return problem(HttpStatus.CONFLICT, "mvp-vote-closed", "Vote fermé",
                "Le vote s'ouvre au début du match et se ferme 24 h après sa fin.");
    }

    @ExceptionHandler(MvpAlreadyVotedException.class)
    ProblemDetail dejaVote(MvpAlreadyVotedException ex) {
        return problem(HttpStatus.CONFLICT, "mvp-already-voted", "Déjà voté", ex.getMessage());
    }

    @ExceptionHandler(InvalidMvpCandidateException.class)
    ProblemDetail candidatInvalide(InvalidMvpCandidateException ex) {
        return problem(HttpStatus.BAD_REQUEST, "invalid-mvp-candidate", "Candidat invalide", ex.getMessage());
    }

    @ExceptionHandler(NoShowNotAllowedException.class)
    ProblemDetail absencesRefusees(NoShowNotAllowedException ex) {
        return problem(HttpStatus.FORBIDDEN, "no-show-not-allowed", "Réservé à l'organisateur", ex.getMessage());
    }

    @ExceptionHandler(NoShowClosedException.class)
    ProblemDetail absencesFermees(NoShowClosedException ex) {
        return problem(HttpStatus.CONFLICT, "no-show-closed", "Signalement fermé",
                "Les absents se signalent entre le début du match et 24 h après sa fin, avant la confirmation du score.");
    }

    @ExceptionHandler(NoShowAlreadyReportedException.class)
    ProblemDetail absencesDejaSignalees(NoShowAlreadyReportedException ex) {
        return problem(HttpStatus.CONFLICT, "no-show-already-reported", "Absents déjà signalés", ex.getMessage());
    }

    @ExceptionHandler(InvalidNoShowException.class)
    ProblemDetail absentInvalide(InvalidNoShowException ex) {
        return problem(HttpStatus.BAD_REQUEST, "invalid-no-show", "Absent invalide", ex.getMessage());
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception ex) {
        log.error("Erreur inattendue", ex);
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
            "Une erreur interne est survenue.");
    }

    private static ProblemDetail problem(HttpStatus status, String type, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setType(URI.create("https://teamslot.app/problems/" + type));
        problem.setTitle(title);
        return problem;
    }
}
