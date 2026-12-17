package ma.teamslot.team.domain;

import java.time.Instant;
import java.util.UUID;

public record Member(UUID userId, Role role, Instant joinedAt) {
  public enum Role { CAPTAIN, VICE_CAPTAIN, MEMBER }
}
