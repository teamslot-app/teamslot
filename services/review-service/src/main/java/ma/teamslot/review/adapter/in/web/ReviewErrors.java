package ma.teamslot.review.adapter.in.web;

import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** Erreurs au format Problem Details (RFC 9457) ; le détail ne recopie jamais la valeur envoyée. */
@RestControllerAdvice
public class ReviewErrors extends ResponseEntityExceptionHandler {

    @ExceptionHandler(IllegalArgumentException.class)
    ProblemDetail tropDeJoueurs(IllegalArgumentException ex) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
        p.setType(URI.create("https://teamslot.app/problems/too-many-players"));
        p.setTitle("Requête invalide");
        return p;
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ProblemDetail identifiantInvalide(MethodArgumentTypeMismatchException ex) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Identifiant de joueur invalide.");
        p.setType(URI.create("https://teamslot.app/problems/invalid-user-id"));
        p.setTitle("Requête invalide");
        return p;
    }
}
