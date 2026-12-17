package ma.teamslot.messaging.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.messaging.domain.ChatModels.*;

public interface ChatStore {
  void project(UUID match, UUID user, Instant eventTime);
  boolean exists(UUID match);
  boolean member(UUID match, UUID user);
  void lockSender(UUID sender);
  void lockConversation(UUID match);
  Optional<StoredMessage> existing(UUID sender, UUID clientMessageId);
  long sentSince(UUID sender, Instant since);
  StoredMessage insert(UUID match, UUID sender, UUID clientMessageId, String content, Instant time);
  List<StoredMessage> history(UUID match, Long sequence, boolean after, int limit);
  boolean olderThan(UUID match,long sequence);
  Optional<Long> sequence(UUID match,UUID message);
  boolean markRead(UUID match,UUID actor,long sequence);
  List<Conversation> conversations(UUID actor,Instant before,UUID beforeMatch,int limit);
}
