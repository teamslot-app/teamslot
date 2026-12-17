package ma.teamslot.messaging.adapter.in.web;

import java.net.URI;
import ma.teamslot.messaging.application.ChatFailure;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {
  @ExceptionHandler(ChatFailure.class)
  ResponseEntity<ProblemDetail> failure(ChatFailure failure){
    HttpStatus status=switch(failure.reason()){
      case BAD_REQUEST -> HttpStatus.BAD_REQUEST;
      case FORBIDDEN -> HttpStatus.FORBIDDEN;
      case NOT_FOUND -> HttpStatus.NOT_FOUND;
      case CONFLICT -> HttpStatus.CONFLICT;
      case RATE_LIMIT -> HttpStatus.TOO_MANY_REQUESTS;
    };
    String type=switch(failure.reason()){
      case FORBIDDEN -> "not-match-participant";
      case CONFLICT -> "client-message-id-conflict";
      default -> failure.reason().name().toLowerCase(java.util.Locale.ROOT).replace('_','-');
    };
    ProblemDetail problem=ProblemDetail.forStatusAndDetail(status,failure.getMessage());
    problem.setType(URI.create("https://teamslot.app/problems/"+type));
    var response=ResponseEntity.status(status).cacheControl(CacheControl.noStore());
    if(status==HttpStatus.TOO_MANY_REQUESTS)response.header(HttpHeaders.RETRY_AFTER,"10");
    return response.body(problem);
  }
}
