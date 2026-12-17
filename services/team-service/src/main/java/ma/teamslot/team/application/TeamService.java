package ma.teamslot.team.application;

import static ma.teamslot.team.application.TeamFailure.Reason.*;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.teamslot.events.Outbox;
import ma.teamslot.team.domain.Invitation;
import ma.teamslot.team.domain.Member;
import ma.teamslot.team.domain.Team;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TeamService {
  private final Teams teams;
  private final Outbox outbox;
  private final Duration invitationValidity;

  public TeamService(Teams teams, Outbox outbox, @Value("${teamslot.team.invitation-validity}") Duration validity) {
    this.teams = teams;
    this.outbox = outbox;
    this.invitationValidity = validity;
  }

  @Transactional
  public Team create(UUID actor, String name, String bio, String city) {
    UUID id = UUID.randomUUID();
    teams.insert(id, name, bio, city, actor);
    teams.addMember(id, actor, Member.Role.CAPTAIN, Instant.now());
    outbox.record(id, "team.created", new Created(id,name,city,actor));
    return get(id);
  }

  @Transactional(readOnly = true)
  public List<Team> mine(UUID actor) {
    return teams.memberships(actor).stream().map(this::get).toList();
  }

  @Transactional(readOnly = true)
  public List<Invitation> pending(UUID actor) {
    return teams.actionableInvitations(actor,Instant.now());
  }

  @Transactional(readOnly = true)
  public Team get(UUID id) {
    Team team = teams.find(id,false).orElseThrow(() -> failure(NOT_FOUND,"Équipe inconnue"));
    return new Team(team.id(),team.name(),team.logoUrl(),team.bio(),team.city(),team.createdBy(),team.status(),teams.members(id));
  }

  @Transactional
  public Invitation invite(UUID actor, UUID teamId, UUID target) {
    lockActive(teamId);
    Member.Role role = role(teamId,actor);
    if (role != Member.Role.CAPTAIN && role != Member.Role.VICE_CAPTAIN)
      throw failure(FORBIDDEN,"Seuls le capitaine et le vice-capitaine peuvent inviter");
    return createInvitation(teamId,target,Invitation.Type.INVITATION);
  }

  @Transactional
  public Invitation requestToJoin(UUID actor, UUID teamId) {
    lockActive(teamId);
    return createInvitation(teamId,actor,Invitation.Type.JOIN_REQUEST);
  }

  private Invitation createInvitation(UUID teamId, UUID user, Invitation.Type type) {
    if (role(teamId,user) != null) throw failure(CONFLICT,"Ce joueur est déjà membre");
    Instant now = Instant.now();
    teams.expireInvitations(teamId,now);
    if (teams.pending(teamId,user)) throw failure(CONFLICT,"Une invitation ou demande est déjà en attente");
    Invitation invitation = new Invitation(UUID.randomUUID(),teamId,user,type,
        Invitation.Status.PENDING,now.plus(invitationValidity));
    teams.invite(invitation);
    outbox.record(teamId,"team.invitation_sent",new Invited(teamId,invitation.id(),user,type));
    return invitation;
  }

  @Transactional
  public Team accept(UUID actor, UUID invitationId) {
    Invitation invitation = actionable(actor,invitationId);
    if (role(invitation.teamId(),invitation.userId()) != null)
      throw failure(CONFLICT,"Ce joueur est déjà membre");
    teams.addMember(invitation.teamId(),invitation.userId(),Member.Role.MEMBER,Instant.now());
    teams.setInvitationStatus(invitation.id(),Invitation.Status.ACCEPTED);
    outbox.record(invitation.teamId(),"team.member_joined",
        Map.of("teamId",invitation.teamId(),"userId",invitation.userId(),"role",Member.Role.MEMBER));
    return get(invitation.teamId());
  }

  @Transactional
  public void decline(UUID actor, UUID invitationId) {
    Invitation invitation = actionable(actor,invitationId);
    teams.setInvitationStatus(invitation.id(),Invitation.Status.DECLINED);
  }

  private Invitation actionable(UUID actor, UUID id) {
    Invitation existing = findInvitation(id);
    // Toutes les mutations d'une équipe prennent le même verrou.
    lockActive(existing.teamId());
    Invitation invitation = findInvitation(id);
    boolean authorized = invitation.type() == Invitation.Type.INVITATION
        ? actor.equals(invitation.userId()) : role(invitation.teamId(),actor) == Member.Role.CAPTAIN;
    if (!authorized) throw failure(FORBIDDEN,"Cette invitation ne vous appartient pas");
    if (invitation.status() != Invitation.Status.PENDING || !invitation.expiresAt().isAfter(Instant.now()))
      throw failure(CONFLICT,"Invitation expirée ou déjà traitée");
    return invitation;
  }

  @Transactional
  public Team changeCaptain(UUID actor, UUID teamId, UUID target) {
    lockActive(teamId);
    if (role(teamId,actor) != Member.Role.CAPTAIN) throw failure(FORBIDDEN,"Le capitaine est seul habilité");
    if (role(teamId,target) == null) throw failure(NOT_FOUND,"Membre actif inconnu");
    if (!actor.equals(target)) {
      teams.changeRole(teamId,actor,Member.Role.MEMBER);
      teams.changeRole(teamId,target,Member.Role.CAPTAIN);
      captainChanged(teamId,actor,target);
    }
    return get(teamId);
  }

  @Transactional
  public void leave(UUID actor, UUID teamId) {
    lockActive(teamId);
    Member.Role role = role(teamId,actor);
    if (role == null) throw failure(NOT_FOUND,"Membre actif inconnu");
    teams.leave(teamId,actor,Instant.now());
    outbox.record(teamId,"team.member_left",Map.of("teamId",teamId,"userId",actor));
    if (role == Member.Role.CAPTAIN) {
      List<Member> remaining = teams.members(teamId);
      if (remaining.isEmpty()) {
        teams.archive(teamId);
      } else {
        Member next = remaining.stream().filter(m -> m.role() == Member.Role.VICE_CAPTAIN)
            .findFirst().orElse(remaining.getFirst());
        teams.changeRole(teamId,next.userId(),Member.Role.CAPTAIN);
        captainChanged(teamId,actor,next.userId());
      }
    }
  }

  private void captainChanged(UUID teamId, UUID oldCaptain, UUID newCaptain) {
    outbox.record(teamId,"team.captain_changed",
        Map.of("teamId",teamId,"previousCaptainId",oldCaptain,"newCaptainId",newCaptain));
  }

  private Member.Role role(UUID teamId, UUID userId) {
    return teams.members(teamId).stream().filter(m -> m.userId().equals(userId))
        .map(Member::role).findFirst().orElse(null);
  }

  private void lockActive(UUID id) {
    Team team = teams.find(id,true).orElseThrow(() -> failure(NOT_FOUND,"Équipe inconnue"));
    if (team.status() != Team.Status.ACTIVE) throw failure(NOT_FOUND,"Équipe inactive");
  }

  private Invitation findInvitation(UUID id) {
    return teams.invitation(id).orElseThrow(() -> failure(NOT_FOUND,"Invitation inconnue"));
  }

  private static TeamFailure failure(TeamFailure.Reason reason, String message) {
    return new TeamFailure(reason,message);
  }

  public record Created(UUID teamId, String name, String city, UUID captainId) {}
  public record Invited(UUID teamId, UUID invitationId, UUID userId, Invitation.Type type) {}
}
