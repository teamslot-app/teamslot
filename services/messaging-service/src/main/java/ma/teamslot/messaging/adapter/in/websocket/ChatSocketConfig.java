package ma.teamslot.messaging.adapter.in.websocket;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;

@Configuration
@EnableScheduling
@EnableWebSocketMessageBroker
public class ChatSocketConfig implements WebSocketMessageBrokerConfigurer {
  private final StompAuthorization auth;
  private final SocketSessions sessions;
  private final String[] origins;
  public ChatSocketConfig(StompAuthorization auth,SocketSessions sessions,
      @Value("${teamslot.messaging.allowed-origins}") String[] origins){
    this.auth=auth;this.sessions=sessions;this.origins=origins;
  }

  @Override
  public void registerStompEndpoints(StompEndpointRegistry registry){
    registry.addEndpoint("/ws").setAllowedOrigins(origins);
  }

  @Override
  public void configureMessageBroker(MessageBrokerRegistry registry){
    registry.enableSimpleBroker("/topic");
    registry.setApplicationDestinationPrefixes("/app");
  }

  @Override
  public void configureClientInboundChannel(ChannelRegistration registration){
    registration.interceptors(auth);
  }

  @Override
  public void configureClientOutboundChannel(ChannelRegistration registration){
    registration.interceptors(new ChannelInterceptor(){
      @Override public Message<?> preSend(Message<?> message,MessageChannel channel){
        String id=SimpMessageHeaderAccessor.getSessionId(message.getHeaders());
        var type=SimpMessageHeaderAccessor.getMessageType(message.getHeaders());
        if(type==org.springframework.messaging.simp.SimpMessageType.MESSAGE&&id!=null&&!sessions.valid(id))return null;
        return message;
      }
    });
  }

  @Override
  public void configureWebSocketTransport(WebSocketTransportRegistration registration){
    registration.setMessageSizeLimit(8192).setSendBufferSizeLimit(65536).setTimeToFirstMessage(10000)
        .addDecoratorFactory(handler->new WebSocketHandlerDecorator(handler){
          @Override public void afterConnectionEstablished(WebSocketSession session)throws Exception{
            sessions.opened(session);super.afterConnectionEstablished(session);
          }
          @Override public void afterConnectionClosed(WebSocketSession session,CloseStatus status)throws Exception{
            sessions.closed(session.getId());super.afterConnectionClosed(session,status);
          }
        });
  }
}
