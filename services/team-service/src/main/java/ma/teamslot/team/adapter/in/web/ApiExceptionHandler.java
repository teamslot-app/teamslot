package ma.teamslot.team.adapter.in.web;

import java.net.URI;
import ma.teamslot.team.application.TeamFailure;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {
  @ExceptionHandler(TeamFailure.class)
  ProblemDetail teamFailure(TeamFailure failure) {
    HttpStatus status = switch (failure.reason()) {
      case NOT_FOUND -> HttpStatus.NOT_FOUND;
      case FORBIDDEN -> HttpStatus.FORBIDDEN;
      case CONFLICT -> HttpStatus.CONFLICT;
    };
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(status,failure.getMessage());
    problem.setType(URI.create("https://teamslot.app/problems/" + failure.reason().name().toLowerCase(java.util.Locale.ROOT).replace('_','-')));
    return problem;
  }
}
