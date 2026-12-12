package ma.teamslot.venue.adapter.in.web;

import java.net.URI;
import ma.teamslot.venue.application.DossierIncompletException;
import ma.teamslot.venue.application.DossierNonEnAttenteException;
import ma.teamslot.venue.application.DossierNonModifiableException;
import ma.teamslot.venue.application.ForbiddenException;
import ma.teamslot.venue.application.InvalidRequestException;
import ma.teamslot.venue.application.NotFoundException;
import ma.teamslot.venue.application.SlotAlreadyReservedException;
import ma.teamslot.venue.application.SlotAlreadyStartedException;
import ma.teamslot.venue.application.SlotOverlapException;
import ma.teamslot.venue.application.StockageIndisponibleException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Erreurs au format Problem Details (RFC 9457), même style que identity-service.
 * La classe parente renvoie déjà 400 pour une date mal formée, un corps invalide
 * ou un identifiant qui n'est pas un UUID.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

  @ExceptionHandler(NotFoundException.class)
  ProblemDetail notFound(NotFoundException ex) {
    return problem(HttpStatus.NOT_FOUND, "not-found", "Ressource introuvable", ex.getMessage());
  }

  @ExceptionHandler(ForbiddenException.class)
  ProblemDetail forbidden(ForbiddenException ex) {
    return problem(HttpStatus.FORBIDDEN, "forbidden", "Accès refusé", ex.getMessage());
  }

  @ExceptionHandler(InvalidRequestException.class)
  ProblemDetail invalidRequest(InvalidRequestException ex) {
    return problem(HttpStatus.BAD_REQUEST, "invalid-request", "Requête invalide", ex.getMessage());
  }

  @ExceptionHandler(SlotOverlapException.class)
  ProblemDetail slotOverlap(SlotOverlapException ex) {
    return problem(HttpStatus.CONFLICT, "slot-overlap", "Créneau en conflit", ex.getMessage());
  }

  @ExceptionHandler(SlotAlreadyReservedException.class)
  ProblemDetail slotAlreadyReserved(SlotAlreadyReservedException ex) {
    return problem(
        HttpStatus.CONFLICT, "slot-already-reserved", "Créneau déjà réservé",
        "Ce créneau est déjà réservé.");
  }

  @ExceptionHandler(SlotAlreadyStartedException.class)
  ProblemDetail slotAlreadyStarted(SlotAlreadyStartedException ex) {
    return problem(
        HttpStatus.CONFLICT, "slot-already-started", "Créneau déjà commencé",
        "Ce créneau a déjà commencé.");
  }

  /** SCRUM-144 : le contrat répond 400 (et non 413) pour un fichier de plus de 5 Mo. */
  @Override
  protected ResponseEntity<Object> handleMaxUploadSizeExceededException(
      MaxUploadSizeExceededException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    ProblemDetail body =
        problem(HttpStatus.BAD_REQUEST, "invalid-request", "Requête invalide",
            "Fichier trop lourd (5 Mo au maximum).");
    return ResponseEntity.badRequest().body(body);
  }

  @ExceptionHandler(DossierNonModifiableException.class)
  ProblemDetail dossierNonModifiable(DossierNonModifiableException ex) {
    return problem(
        HttpStatus.CONFLICT, "application-not-editable", "Dossier non modifiable", ex.getMessage());
  }

  @ExceptionHandler(DossierNonEnAttenteException.class)
  ProblemDetail dossierNonEnAttente(DossierNonEnAttenteException ex) {
    return problem(
        HttpStatus.CONFLICT, "application-not-pending", "Dossier déjà traité", ex.getMessage());
  }

  @ExceptionHandler(DossierIncompletException.class)
  ProblemDetail dossierIncomplet(DossierIncompletException ex) {
    ProblemDetail problem =
        problem(HttpStatus.CONFLICT, "application-incomplete", "Dossier incomplet", ex.getMessage());
    problem.setProperty("missing", ex.getManquants());
    return problem;
  }

  @ExceptionHandler(StockageIndisponibleException.class)
  ProblemDetail stockageIndisponible(StockageIndisponibleException ex) {
    return problem(
        HttpStatus.SERVICE_UNAVAILABLE, "storage-unavailable", "Stockage indisponible", ex.getMessage());
  }

  private static ProblemDetail problem(HttpStatus status, String type, String title, String detail) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
    problem.setType(URI.create("https://teamslot.app/problems/" + type));
    problem.setTitle(title);
    return problem;
  }
}
