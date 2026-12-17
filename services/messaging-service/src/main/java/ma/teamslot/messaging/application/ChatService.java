package ma.teamslot.messaging.application;

import static ma.teamslot.messaging.application.ChatFailure.Reason.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import ma.teamslot.messaging.domain.ChatModels.*;
import org.springframework.stereotype.Service;
import org.springframework.context.ApplicationEventPublisher;
import ma.teamslot.messaging.domain.ChatEvent;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ChatService {
  private final ChatStore store;
  private final ApplicationEventPublisher events;
  public ChatService(ChatStore store,ApplicationEventPublisher events){this.store=store;this.events=events;}

  @Transactional
  public void project(UUID match,UUID user,Instant time){store.project(match,user,time);}

  @Transactional(readOnly=true)
  public void requireMember(UUID match,UUID actor){
    if(!store.exists(match))throw failure(NOT_FOUND,"Discussion inconnue");
    if(!store.member(match,actor))throw failure(FORBIDDEN,"Vous ne participez pas à ce match");
  }

  @Transactional
  public SendResult send(UUID match,UUID actor,UUID clientId,String content){
    requireMember(match,actor);
    store.lockSender(actor);
    store.lockConversation(match);
    var existing=store.existing(actor,clientId);
    if(existing.isPresent()){
      Message previous=existing.get().message();
      if(!previous.matchId().equals(match)||!previous.content().equals(content))
        throw failure(CONFLICT,"Identifiant de message déjà utilisé");
      return new SendResult(previous,false);
    }
    Instant now=Instant.now();
    if(store.sentSince(actor,now.minusSeconds(10))>=10)throw failure(RATE_LIMIT,"Réessayez dans dix secondes");
    Message message=store.insert(match,actor,clientId,content,now).message();
    events.publishEvent(ChatEvent.message(message));
    return new SendResult(message,true);
  }

  @Transactional(readOnly=true)
  public MessageSlice messages(UUID match,UUID actor,String before,String after,int limit){
    requireMember(match,actor);
    validateLimit(limit);
    if(before!=null&&after!=null)throw failure(BAD_REQUEST,"Choisissez before ou after");
    Long seq=before!=null?parseMessageCursor(before,match):after!=null?parseMessageCursor(after,match):null;
    List<StoredMessage> list=new ArrayList<>(store.history(match,seq,after!=null,limit));
    if(after==null)Collections.reverse(list);
    if(list.isEmpty())return new MessageSlice(List.of(),null,null);
    long first=list.getFirst().seq(),last=list.getLast().seq();
    return new MessageSlice(list.stream().map(StoredMessage::message).toList(),
        store.olderThan(match,first)?encode(match+"|"+first):null,encode(match+"|"+last));
  }

  @Transactional
  public void read(UUID match,UUID actor,UUID message){
    requireMember(match,actor);
    long seq=store.sequence(match,message).orElseThrow(()->failure(BAD_REQUEST,"Message hors discussion"));
    if(store.markRead(match,actor,seq))events.publishEvent(ChatEvent.read(match,actor,message));
  }

  @Transactional(readOnly=true)
  public ConversationSlice conversations(UUID actor,String cursor,int limit){
    validateLimit(limit);
    Instant before=null;
    UUID beforeMatch=null;
    if(cursor!=null){
      try{
        String[] parts=decode(cursor).split("\\|",-1);
        if(parts.length!=2)throw new IllegalArgumentException();
        before=Instant.parse(parts[0]);beforeMatch=UUID.fromString(parts[1]);
        if(before.isBefore(Instant.parse("2000-01-01T00:00:00Z"))||before.isAfter(Instant.parse("2100-01-01T00:00:00Z")))throw new IllegalArgumentException();
      }catch(RuntimeException e){throw failure(BAD_REQUEST,"Curseur invalide");}
    }
    List<Conversation> results=store.conversations(actor,before,beforeMatch,limit+1);
    boolean more=results.size()>limit;
    List<Conversation> items=more?results.subList(0,limit):results;
    Conversation last=more?items.getLast():null;
    return new ConversationSlice(items,more?encode(last.lastActivityAt()+"|"+last.matchId()):null);
  }

  private static Long parseMessageCursor(String cursor,UUID match){
    try{
      String[] parts=decode(cursor).split("\\|",-1);
      if(parts.length!=2||!UUID.fromString(parts[0]).equals(match))throw new IllegalArgumentException();
      long seq=Long.parseLong(parts[1]);if(seq<1)throw new IllegalArgumentException();
      return seq;
    }catch(RuntimeException e){throw failure(BAD_REQUEST,"Curseur invalide");}
  }

  private static void validateLimit(int limit){if(limit<1||limit>50)throw failure(BAD_REQUEST,"Limite de 1 à 50");}
  private static String encode(String value){return Base64.getUrlEncoder().withoutPadding().encodeToString(value.getBytes(StandardCharsets.UTF_8));}
  private static String decode(String value){
    if(value.isEmpty()||value.length()>200)throw new IllegalArgumentException();
    return new String(Base64.getUrlDecoder().decode(value),StandardCharsets.UTF_8);
  }
  private static ChatFailure failure(ChatFailure.Reason reason,String detail){return new ChatFailure(reason,detail);}
}
