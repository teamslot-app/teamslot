package ma.teamslot.messaging.adapter.in.kafka;

import java.util.Objects;
import java.util.UUID;
import ma.teamslot.events.Correlation;
import ma.teamslot.events.EventEnvelope;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.messaging.application.ChatService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

@Component
@ConditionalOnProperty(name="teamslot.messaging.consumers.enabled",havingValue="true",matchIfMissing=true)
public class MatchProjection {
  private final EventReader reader;
  private final IdempotentProcessor processor;
  private final ChatService chat;
  public MatchProjection(EventReader reader,IdempotentProcessor processor,ChatService chat){
    this.reader=reader;this.processor=processor;this.chat=chat;
  }

  @KafkaListener(topics={"match.created","match.participant_added","match.join_accepted"})
  public void consume(String message,@Header(KafkaHeaders.RECEIVED_TOPIC) String topic){
    EventEnvelope<JsonNode> event=reader.lire(message);
    if(!event.producer().equals("match-service")||!event.type().equals(topic)||event.version()!=1)return;
    JsonNode data=event.data();
    UUID match=uuid(data,"matchId");
    UUID user=switch(topic){
      case "match.created" -> uuid(data,"ownerId");
      case "match.participant_added" -> {
        JsonNode value=data.get("userId");
        if(value==null||value.isNull()){
          if(data.get("guestName")==null||data.get("guestName").isNull())throw new IllegalArgumentException("Participant invalide");
          yield null;
        }
        yield uuid(data,"userId");
      }
      case "match.join_accepted" -> uuid(data,"userId");
      default -> throw new IllegalArgumentException("Topic inattendu");
    };
    Correlation.pendant(event.correlationId(),()->processor.traiterUneFois(event.eventId(),
        ()->chat.project(match,user,event.occurredAt())));
  }

  private static UUID uuid(JsonNode data,String field){
    JsonNode node=Objects.requireNonNull(data.get(field),field);
    return UUID.fromString(node.asText());
  }
}
