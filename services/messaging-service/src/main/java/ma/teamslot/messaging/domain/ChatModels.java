package ma.teamslot.messaging.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ChatModels {
  private ChatModels() {}
  public record Message(UUID id, UUID clientMessageId, UUID matchId, UUID senderId, String content, Instant sentAt) {}
  public record StoredMessage(long seq, Message message) {}
  public record MessageSlice(List<Message> items, String olderCursor, String newerCursor) {}
  public record Preview(UUID senderId, String contentPreview, Instant sentAt) {}
  public record Conversation(UUID matchId, Preview lastMessage, long unreadCount, Instant lastActivityAt) {}
  public record ConversationSlice(List<Conversation> items, String nextCursor) {}
  public record SendResult(Message message, boolean created) {}
}
