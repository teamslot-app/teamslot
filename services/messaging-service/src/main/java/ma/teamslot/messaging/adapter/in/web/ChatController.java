package ma.teamslot.messaging.adapter.in.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import ma.teamslot.messaging.application.ChatService;
import ma.teamslot.messaging.domain.ChatModels.*;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class ChatController {
  private final ChatService chat;
  public ChatController(ChatService chat){this.chat=chat;}

  @GetMapping("/conversations")
  public ResponseEntity<ConversationSlice> conversations(@AuthenticationPrincipal Jwt jwt,
      @RequestParam(required=false) String cursor,@RequestParam(defaultValue="30") int limit){
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(chat.conversations(actor(jwt),cursor,limit));
  }

  @GetMapping("/matches/{matchId}/messages")
  public ResponseEntity<MessageSlice> messages(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID matchId,
      @RequestParam(required=false) String before,@RequestParam(required=false) String after,@RequestParam(defaultValue="30") int limit){
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(chat.messages(matchId,actor(jwt),before,after,limit));
  }

  @PostMapping("/matches/{matchId}/messages")
  public ResponseEntity<Message> send(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID matchId,@Valid @RequestBody Send request){
    SendResult result=chat.send(matchId,actor(jwt),request.clientMessageId(),request.content());
    return ResponseEntity.status(result.created()?201:200).cacheControl(CacheControl.noStore()).body(result.message());
  }

  @PostMapping("/matches/{matchId}/read")
  public ResponseEntity<Void> read(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID matchId,@Valid @RequestBody Read request){
    chat.read(matchId,actor(jwt),request.upToMessageId());
    return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
  }

  private static UUID actor(Jwt jwt){return UUID.fromString(jwt.getSubject());}
  public record Send(@NotNull UUID clientMessageId,@NotBlank @Size(max=2000) String content){}
  public record Read(@NotNull UUID upToMessageId){}
}
