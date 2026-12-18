package ma.teamslot.messaging.adapter.in.websocket;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.UUID;
import ma.teamslot.messaging.application.ChatFailure;
import ma.teamslot.messaging.application.ChatService;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.support.ExecutorSubscribableChannel;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;

class StompAuthorizationTests {
  private final UUID actor=UUID.randomUUID(), match=UUID.randomUUID();
  private final JwtDecoder decoder=mock(JwtDecoder.class);
  private final ChatService chat=mock(ChatService.class);
  private final SocketSessions sessions=new SocketSessions();
  private final StompAuthorization auth=new StompAuthorization(decoder,chat,sessions);
  private final ExecutorSubscribableChannel channel=new ExecutorSubscribableChannel();

  @Test
  void connectRequiresValidTokenAndRemovesTokenHeader(){
    StompHeaderAccessor missing=accessor(StompCommand.CONNECT);
    assertThatThrownBy(()->auth.preSend(message(missing),channel)).isInstanceOf(AccessDeniedException.class);
    StompHeaderAccessor connected=connect();
    assertThat(connected.getUser().getName()).isEqualTo(actor.toString());
    assertThat(connected.getFirstNativeHeader("Authorization")).isNull();
    verify(decoder).decode("token");
  }

  @Test
  void onlyParticipantsMaySubscribeAndOnlyTypingCanBeSent(){
    StompHeaderAccessor connected=connect();
    StompHeaderAccessor sub=accessor(StompCommand.SUBSCRIBE);
    sub.setUser(connected.getUser());sub.setDestination("/topic/matches/"+match);
    assertThat(auth.preSend(message(sub),channel)).isNotNull();
    verify(chat).requireMember(match,actor);
    doThrow(new ChatFailure(ChatFailure.Reason.FORBIDDEN,"interdit")).when(chat).requireMember(match,actor);
    assertThatThrownBy(()->auth.preSend(message(sub),channel)).isInstanceOf(ChatFailure.class);
    StompHeaderAccessor wrong=accessor(StompCommand.SEND);
    wrong.setUser(connected.getUser());wrong.setDestination("/topic/matches/"+match);
    assertThatThrownBy(()->auth.preSend(message(wrong),channel)).isInstanceOf(AccessDeniedException.class);
  }

  @Test
  void expiryIsRequiredAndTypingCannotCarryContent(){
    when(decoder.decode("token")).thenReturn(token(Instant.now().minusSeconds(1)));
    StompHeaderAccessor expired=accessor(StompCommand.CONNECT);
    expired.setNativeHeader("Authorization","Bearer token");
    assertThatThrownBy(()->auth.preSend(message(expired),channel)).isInstanceOf(AccessDeniedException.class);
    StompHeaderAccessor connected=connect();
    StompHeaderAccessor typing=accessor(StompCommand.SEND);
    typing.setUser(connected.getUser());typing.setDestination("/app/matches/"+match+"/typing");
    assertThat(auth.preSend(message(typing),channel)).isNotNull();
    assertThatThrownBy(()->auth.preSend(MessageBuilder.createMessage(new byte[]{1},typing.getMessageHeaders()),channel))
        .isInstanceOf(AccessDeniedException.class);
  }

  private StompHeaderAccessor connect(){
    when(decoder.decode("token")).thenReturn(token(Instant.now().plusSeconds(60)));
    StompHeaderAccessor accessor=accessor(StompCommand.CONNECT);
    accessor.setNativeHeader("Authorization","Bearer token");
    auth.preSend(message(accessor),channel);
    return accessor;
  }
  private Jwt token(Instant expiry){
    return Jwt.withTokenValue("token").header("alg","RS256").subject(actor.toString())
        .issuedAt(Instant.now().minusSeconds(120)).expiresAt(expiry).build();
  }
  private static StompHeaderAccessor accessor(StompCommand command){
    StompHeaderAccessor accessor=StompHeaderAccessor.create(command);
    accessor.setSessionId("test-session");accessor.setLeaveMutable(true);return accessor;
  }
  private static Message<byte[]> message(StompHeaderAccessor accessor){
    return MessageBuilder.createMessage(new byte[0],accessor.getMessageHeaders());
  }
}
