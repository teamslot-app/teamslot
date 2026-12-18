package ma.teamslot.apigateway.security;

import java.nio.charset.StandardCharsets;
import java.time.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.server.*;
import reactor.core.publisher.Mono;

@Component
@Order(-200)
public class SearchRateLimitFilter implements WebFilter {
    private final ClientRateLimiter limiter;
    private final int trustedProxies;

    public SearchRateLimitFilter(@Value("${teamslot.rate-limit.search.max-attempts:60}") int attempts,
            @Value("${teamslot.rate-limit.login.trusted-proxies:0}") int trustedProxies) {
        if (attempts<1 || trustedProxies<0) throw new IllegalArgumentException("Limite de recherche invalide");
        this.limiter=new ClientRateLimiter(attempts,Duration.ofMinutes(1),Clock.systemUTC());
        this.trustedProxies=trustedProxies;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange,WebFilterChain chain) {
        var request=exchange.getRequest();
        String path=request.getPath().pathWithinApplication().value();
        if (!HttpMethod.GET.equals(request.getMethod()) || !path.startsWith("/api/v1/search/"))
            return chain.filter(exchange);
        String key=ClientRateLimiter.clientKey(request.getRemoteAddress(),
                request.getHeaders().getValuesAsList("X-Forwarded-For"),trustedProxies);
        if (limiter.tryAcquire(key)) {
            return chain.filter(exchange).onErrorResume(failure -> {
                var response=exchange.getResponse();
                if (response.isCommitted()) return Mono.empty();
                response.setStatusCode(HttpStatus.SERVICE_UNAVAILABLE);
                response.getHeaders().setCacheControl("no-store");
                return response.setComplete();
            });
        }
        var response=exchange.getResponse();
        response.setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
        response.getHeaders().set(HttpHeaders.RETRY_AFTER,"60");
        response.getHeaders().setCacheControl("no-store");
        response.getHeaders().setContentType(MediaType.APPLICATION_PROBLEM_JSON);
        byte[] body="{\"type\":\"https://teamslot.app/problems/too-many-requests\",\"title\":\"Trop de recherches\",\"status\":429}"
                .getBytes(StandardCharsets.UTF_8);
        return response.writeWith(Mono.just(response.bufferFactory().wrap(body)));
    }
}
