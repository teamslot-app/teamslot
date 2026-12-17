package ma.teamslot.team.domain;

import java.time.Instant;
import java.util.UUID;

public record Invitation(UUID id, UUID teamId, UUID userId, Type type, Status status, Instant expiresAt) {
  public enum Type { INVITATION, JOIN_REQUEST }
  public enum Status { PENDING, ACCEPTED, DECLINED, EXPIRED }
}
