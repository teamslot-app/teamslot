package ma.teamslot.team.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.team.domain.Invitation;
import ma.teamslot.team.domain.Member;
import ma.teamslot.team.domain.Team;

public interface Teams {
  void insert(UUID id, String name, String bio, String city, UUID creator);
  Optional<Team> find(UUID id, boolean lock);
  List<UUID> memberships(UUID userId);
  List<Invitation> actionableInvitations(UUID userId, Instant now);
  List<Member> members(UUID teamId);
  void addMember(UUID teamId, UUID userId, Member.Role role, Instant now);
  void leave(UUID teamId, UUID userId, Instant now);
  void changeRole(UUID teamId, UUID userId, Member.Role role);
  void archive(UUID teamId);
  Optional<Invitation> invitation(UUID id);
  void expireInvitations(UUID teamId, Instant now);
  boolean pending(UUID teamId, UUID userId);
  void invite(Invitation invitation);
  void setInvitationStatus(UUID id, Invitation.Status status);
}
