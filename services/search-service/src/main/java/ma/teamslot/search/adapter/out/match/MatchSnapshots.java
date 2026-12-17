package ma.teamslot.search.adapter.out.match;

import java.time.Duration;
import java.util.UUID;
import ma.teamslot.search.domain.SearchModels.MatchSnapshot;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Component
public class MatchSnapshots {
    private final RestClient http;

    public MatchSnapshots(@Value("${teamslot.search.match-url}") String baseUrl) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(5));
        this.http = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }

    public MatchSnapshot read(UUID id) {
        try {
            var snapshot = http.get().uri("/internal/search/matches/{id}",id)
                    .retrieve().body(MatchSnapshot.class);
            if (snapshot == null || !id.equals(snapshot.matchId())) throw new IllegalStateException("Snapshot invalide");
            return snapshot;
        } catch (HttpClientErrorException.NotFound absent) {
            return null;
        }
    }
}
