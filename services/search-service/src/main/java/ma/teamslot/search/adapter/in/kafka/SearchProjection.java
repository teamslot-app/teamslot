package ma.teamslot.search.adapter.in.kafka;

import java.util.Objects;
import java.util.UUID;
import ma.teamslot.events.*;
import ma.teamslot.search.application.NearbySearch;
import ma.teamslot.search.adapter.out.match.MatchSnapshots;
import ma.teamslot.search.domain.SearchModels.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

@Component
@ConditionalOnProperty(name="teamslot.search.consumers.enabled",havingValue="true",matchIfMissing=true)
public class SearchProjection {
    private final EventReader reader;
    private final IdempotentProcessor processor;
    private final NearbySearch index;
    private final MatchSnapshots snapshots;

    public SearchProjection(EventReader reader,IdempotentProcessor processor,NearbySearch index,MatchSnapshots snapshots) {
        this.reader=reader;this.processor=processor;this.index=index;this.snapshots=snapshots;
    }

    @KafkaListener(topics={"venue.created","match.created","match.spots_opened","match.join_accepted","match.cancelled"})
    public void consume(String message,@Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        EventEnvelope<JsonNode> event=reader.lire(message);
        String producer=topic.startsWith("venue.")?"venue-service":"match-service";
        if (!event.producer().equals(producer) || !event.type().equals(topic) || event.version()!=1) return;
        Correlation.pendant(event.correlationId(),()->{
            if (topic.equals("venue.created")) {
                JsonNode data=event.data();
                JsonNode price=field(data,"pricePerHour");
                Venue venue=new Venue(uuid(data,"venueId"),field(data,"name").asText(),
                        field(data,"latitude").asDouble(),field(data,"longitude").asDouble(),
                        new Money(field(price,"amount").asLong(),field(price,"currency").asText()),
                        field(data,"acceptsOnSitePayment").asBoolean(),event.occurredAt());
                processor.traiterUneFois(event.eventId(),()->index.project(venue));
            } else {
                UUID match=uuid(event.data(),"matchId");
                // Read the latest public state; independent Kafka topics may arrive out of order.
                MatchSnapshot snapshot=snapshots.read(match);
                processor.traiterUneFois(event.eventId(),()->{
                    if (snapshot==null) index.remove(match);
                    else index.project(snapshot);
                });
            }
        });
    }

    private static JsonNode field(JsonNode data,String key) {
        JsonNode value=Objects.requireNonNull(data.get(key),key);
        if (value.isNull()) throw new IllegalArgumentException(key);
        return value;
    }
    private static UUID uuid(JsonNode data,String key) { return UUID.fromString(field(data,key).asText()); }
}
