package ma.teamslot.messaging.adapter.in.websocket;

import java.util.UUID;
import ma.teamslot.messaging.application.ChatService;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

@Component
public class StompAuthorization implements ChannelInterceptor {
  private final JwtDecoder decoder;
  private final ChatService chat;
  private final SocketSessions sessions;
  public StompAuthorization(JwtDecoder decoder,ChatService chat,SocketSessions sessions){
    this.decoder=decoder;this.chat=chat;this.sessions=sessions;
  }

  @Override
  public Message<?> preSend(Message<?> message,MessageChannel channel){
    StompHeaderAccessor accessor=MessageHeaderAccessor.getAccessor(message,StompHeaderAccessor.class);
    if(accessor==null)return message;
    StompCommand command=accessor.getCommand();
    if(command==null||command==StompCommand.DISCONNECT)return message;
    if(command==StompCommand.CONNECT||command==StompCommand.STOMP){
      String bearer=accessor.getFirstNativeHeader("Authorization");
      if(bearer==null)bearer=accessor.getFirstNativeHeader("authorization");
      accessor.removeNativeHeader("Authorization");
      accessor.removeNativeHeader("authorization");
      if(bearer==null||!bearer.startsWith("Bearer "))throw denied();
      try{
        var jwt=decoder.decode(bearer.substring(7));
        UUID.fromString(jwt.getSubject());
        if(!sessions.authenticate(accessor.getSessionId(),jwt.getExpiresAt()))throw denied();
        accessor.setUser(new JwtAuthenticationToken(jwt));
      }catch(JwtException|IllegalArgumentException e){throw denied();}
      return message;
    }
    if(accessor.getUser()==null||!sessions.valid(accessor.getSessionId()))throw denied();
    if(command==StompCommand.UNSUBSCRIBE)return message;
    String destination=accessor.getDestination();
    UUID match;
    if(command==StompCommand.SUBSCRIBE){
      match=matchId(destination,"/topic/matches/","");
    }else if(command==StompCommand.SEND){
      match=matchId(destination,"/app/matches/","/typing");
      if(!(message.getPayload() instanceof byte[] bytes)||bytes.length!=0)throw denied();
    }else{
      throw denied();
    }
    chat.requireMember(match,UUID.fromString(accessor.getUser().getName()));
    return message;
  }

  private static UUID matchId(String destination,String prefix,String suffix){
    if(destination==null||!destination.startsWith(prefix)||!destination.endsWith(suffix))throw denied();
    try{
      String id=destination.substring(prefix.length(),destination.length()-suffix.length());
      UUID match=UUID.fromString(id);
      if(!match.toString().equals(id))throw denied();
      return match;
    }catch(IllegalArgumentException e){throw denied();}
  }
  private static AccessDeniedException denied(){return new AccessDeniedException("Accès STOMP refusé");}
}
