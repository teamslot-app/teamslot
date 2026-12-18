package ma.teamslot.messaging.adapter.in.websocket;

import java.security.Principal;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import ma.teamslot.messaging.application.ChatService;
import ma.teamslot.messaging.domain.ChatEvent;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.event.TransactionalEventListener;

@Controller
public class ChatBroadcast {
  private final ChatService chat;
  private final SimpMessagingTemplate broker;
  private final ConcurrentHashMap<String,Instant> typing=new ConcurrentHashMap<>();
  public ChatBroadcast(ChatService chat,SimpMessagingTemplate broker){this.chat=chat;this.broker=broker;}

  @TransactionalEventListener
  public void publish(ChatEvent event){broker.convertAndSend("/topic/matches/"+event.matchId(),event);}

  @MessageMapping("/matches/{matchId}/typing")
  public void typing(@DestinationVariable UUID matchId,Principal principal){
    UUID actor=UUID.fromString(principal.getName());
    chat.requireMember(matchId,actor);
    Instant now=Instant.now();
    AtomicBoolean send=new AtomicBoolean();
    typing.compute(actor+":"+matchId,(key,last)->{
      if(last==null||!last.plusSeconds(3).isAfter(now)){send.set(true);return now;}
      return last;
    });
    if(send.get())publish(ChatEvent.typing(matchId,actor));
  }

  @Scheduled(fixedDelay=10000)
  void expireTyping(){Instant cutoff=Instant.now().minusSeconds(10);typing.entrySet().removeIf(e->e.getValue().isBefore(cutoff));}
}
