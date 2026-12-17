package ma.teamslot.messaging;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.lang.reflect.Type;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.*;
import ma.teamslot.messaging.application.ChatService;
import ma.teamslot.messaging.domain.ChatEvent;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.SimpleMessageConverter;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class ChatSocketIntegrationTests {
  @LocalServerPort int port;
  @MockitoBean JwtDecoder decoder;
  @Autowired ChatService chat;

  @Test
  void authenticatedParticipantReceivesCommittedMessageOverWebSocket() throws Exception {
    UUID match=UUID.randomUUID(), owner=UUID.randomUUID(), member=UUID.randomUUID();
    chat.project(match,owner,Instant.now());chat.project(match,member,Instant.now());
    when(decoder.decode("valid-token")).thenReturn(Jwt.withTokenValue("valid-token").header("alg","RS256")
        .subject(member.toString()).issuedAt(Instant.now().minusSeconds(1)).expiresAt(Instant.now().plusSeconds(60)).build());
    WebSocketStompClient client=new WebSocketStompClient(new StandardWebSocketClient());
    client.setMessageConverter(new SimpleMessageConverter());
    StompHeaders connect=new StompHeaders();connect.add("Authorization","Bearer valid-token");
    StompSession session=null;
    try{
      session=client.connectAsync("ws://localhost:"+port+"/ws",new WebSocketHttpHeaders(),connect,
          new StompSessionHandlerAdapter(){}).get(10,TimeUnit.SECONDS);
      BlockingQueue<String> received=new LinkedBlockingQueue<>();
      session.subscribe("/topic/matches/"+match,new StompFrameHandler(){
        @Override public Type getPayloadType(StompHeaders headers){return byte[].class;}
        @Override public void handleFrame(StompHeaders headers,Object payload){received.add(new String((byte[])payload,java.nio.charset.StandardCharsets.UTF_8));}
      });
      String event=null;
      for(int attempt=0;attempt<5&&event==null;attempt++){
        chat.send(match,owner,UUID.randomUUID(),"test diffusion");
        event=received.poll(2,TimeUnit.SECONDS);
      }
      assertThat(event).isNotNull().contains("MESSAGE","test diffusion",match.toString());
    }finally{
      if(session!=null&&session.isConnected())session.disconnect();
      client.stop();
    }
  }
}
