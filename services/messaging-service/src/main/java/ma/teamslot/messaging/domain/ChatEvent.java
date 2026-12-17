package ma.teamslot.messaging.domain;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.UUID;
import ma.teamslot.messaging.domain.ChatModels.Message;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ChatEvent(Type type,UUID matchId,Message message,UUID userId,UUID upToMessageId){
  public enum Type { MESSAGE, TYPING, READ }
  public static ChatEvent message(Message message){return new ChatEvent(Type.MESSAGE,message.matchId(),message,null,null);}
  public static ChatEvent read(UUID match,UUID user,UUID message){return new ChatEvent(Type.READ,match,null,user,message);}
  public static ChatEvent typing(UUID match,UUID user){return new ChatEvent(Type.TYPING,match,null,user,null);}
}
