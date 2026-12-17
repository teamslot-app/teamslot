package ma.teamslot.messaging.adapter.in.websocket;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;

@Component
public class SocketSessions {
  private final Map<String,WebSocketSession> sockets=new ConcurrentHashMap<>();
  private final Map<String,Instant> expirations=new ConcurrentHashMap<>();

  void opened(WebSocketSession session){sockets.put(session.getId(),session);}
  void closed(String id){sockets.remove(id);expirations.remove(id);}

  boolean authenticate(String id,Instant expiration){
    return expiration!=null&&expiration.isAfter(Instant.now())&&expirations.putIfAbsent(id,expiration)==null;
  }

  boolean valid(String id){
    Instant expires=expirations.get(id);
    return expires!=null&&expires.isAfter(Instant.now());
  }

  @Scheduled(fixedDelay=1000)
  void closeExpired(){
    expirations.forEach((id,expires)->{
      if(!expires.isAfter(Instant.now())){
        WebSocketSession socket=sockets.get(id);
        if(socket!=null&&socket.isOpen()){
          try{socket.close(CloseStatus.POLICY_VIOLATION);}catch(IOException ignored){}
        }
        expirations.remove(id,expires);
      }
    });
  }
}
