package ma.teamslot.apigateway.security;

import static org.assertj.core.api.Assertions.assertThat;
import java.net.InetSocketAddress;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

class SearchRateLimitTests {
    @Test
    void separateClientsAndSharedLimitAcrossSearchRoutes() {
        var filter=new SearchRateLimitFilter(2,0);
        var client=new InetSocketAddress("127.0.0.1",1234);
        for (String path : new String[]{"/api/v1/search/venues","/api/v1/search/matches/open"}) {
            var exchange=MockServerWebExchange.from(MockServerHttpRequest.get(path).remoteAddress(client));
            filter.filter(exchange,e->Mono.empty()).block();
            assertThat(exchange.getResponse().getStatusCode()).isNull();
        }
        var denied=MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/search/venues").remoteAddress(client));
        filter.filter(denied,e->Mono.empty()).block();
        assertThat(denied.getResponse().getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(denied.getResponse().getHeaders().getFirst("Retry-After")).isEqualTo("60");
        var other=MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/search/venues")
                .remoteAddress(new InetSocketAddress("127.0.0.2",1234)));
        filter.filter(other,e->Mono.empty()).block();
        assertThat(other.getResponse().getStatusCode()).isNull();
    }
}
