package ma.teamslot.search.adapter.in.web;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class SearchErrors extends ResponseEntityExceptionHandler {
    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<ProblemDetail> invalid(IllegalArgumentException failure) {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,failure.getMessage());
        return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(problem);
    }
}
