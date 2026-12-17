package ma.teamslot.team.domain;

import java.util.List;
import java.util.UUID;

public record Team(UUID id, String name, String logoUrl, String bio, String city, UUID createdBy,
                   Status status, List<Member> members) {
  public enum Status { ACTIVE, ARCHIVED }
}
