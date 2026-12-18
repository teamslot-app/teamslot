package ma.teamslot.team.adapter.out.persistence;

import java.time.Instant;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.team.application.Teams;
import ma.teamslot.team.domain.Invitation;
import ma.teamslot.team.domain.Member;
import ma.teamslot.team.domain.Team;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcTeams implements Teams {
  private final JdbcClient jdbc;

  public JdbcTeams(JdbcClient jdbc) { this.jdbc = jdbc; }

  @Override
  public void insert(UUID id, String name, String bio, String city, UUID creator) {
    jdbc.sql("INSERT INTO team(id,name,bio,city,created_by,status) VALUES (:id,:name,:bio,:city,:creator,'ACTIVE')")
        .param("id", id).param("name", name).param("bio", bio).param("city", city).param("creator", creator).update();
  }

  @Override
  public Optional<Team> find(UUID id, boolean lock) {
    String sql = "SELECT * FROM team WHERE id=:id" + (lock ? " FOR UPDATE" : "");
    return jdbc.sql(sql).param("id", id).query((rs, row) ->
        new Team(rs.getObject("id", UUID.class), rs.getString("name"), null, rs.getString("bio"),
            rs.getString("city"), rs.getObject("created_by", UUID.class),
            Team.Status.valueOf(rs.getString("status")), List.of())).optional();
  }

  @Override
  public List<UUID> memberships(UUID userId) {
    return jdbc.sql("""
        SELECT m.team_id FROM team_member m JOIN team t ON t.id=m.team_id
        WHERE m.user_id=:user AND m.left_at IS NULL AND t.status='ACTIVE'
        ORDER BY t.name, t.id
        """).param("user",userId).query(UUID.class).list();
  }

  @Override
  public List<Invitation> actionableInvitations(UUID userId, Instant now) {
    return jdbc.sql("""
        SELECT i.* FROM team_invitation i JOIN team t ON t.id=i.team_id
        WHERE t.status='ACTIVE' AND i.status='PENDING' AND i.expires_at>:now
          AND ((i.type='INVITATION' AND i.user_id=:user)
            OR (i.type='JOIN_REQUEST' AND EXISTS (
              SELECT 1 FROM team_member m WHERE m.team_id=i.team_id
                AND m.user_id=:user AND m.left_at IS NULL AND m.role='CAPTAIN')))
        ORDER BY i.expires_at, i.id
        """).param("user",userId).param("now",Timestamp.from(now)).query((rs,row) ->
        new Invitation(rs.getObject("id",UUID.class),rs.getObject("team_id",UUID.class),
            rs.getObject("user_id",UUID.class),Invitation.Type.valueOf(rs.getString("type")),
            Invitation.Status.valueOf(rs.getString("status")),rs.getTimestamp("expires_at").toInstant())).list();
  }

  @Override
  public List<Member> members(UUID id) {
    return jdbc.sql("SELECT user_id, role, joined_at FROM team_member WHERE team_id=:id AND left_at IS NULL ORDER BY joined_at, id")
        .param("id", id).query((rs,row) -> new Member(rs.getObject("user_id", UUID.class),
            Member.Role.valueOf(rs.getString("role")),rs.getTimestamp("joined_at").toInstant())).list();
  }

  @Override
  public void addMember(UUID teamId, UUID userId, Member.Role role, Instant now) {
    jdbc.sql("INSERT INTO team_member(id,team_id,user_id,role,joined_at) VALUES (:id,:team,:user,:role,:now)")
        .param("id",UUID.randomUUID()).param("team",teamId).param("user",userId)
        .param("role",role.name()).param("now",Timestamp.from(now)).update();
  }

  @Override
  public void leave(UUID teamId, UUID userId, Instant now) {
    jdbc.sql("UPDATE team_member SET left_at=:now WHERE team_id=:team AND user_id=:user AND left_at IS NULL")
        .param("team",teamId).param("user",userId).param("now",Timestamp.from(now)).update();
  }

  @Override
  public void changeRole(UUID teamId, UUID userId, Member.Role role) {
    jdbc.sql("UPDATE team_member SET role=:role WHERE team_id=:team AND user_id=:user AND left_at IS NULL")
        .param("team",teamId).param("user",userId).param("role",role.name()).update();
  }

  @Override
  public void archive(UUID teamId) {
    jdbc.sql("UPDATE team SET status='ARCHIVED' WHERE id=:id").param("id",teamId).update();
    jdbc.sql("UPDATE team_invitation SET status='EXPIRED' WHERE team_id=:id AND status='PENDING'")
        .param("id",teamId).update();
  }

  @Override
  public Optional<Invitation> invitation(UUID id) {
    return jdbc.sql("SELECT * FROM team_invitation WHERE id=:id").param("id",id).query((rs,row) ->
        new Invitation(rs.getObject("id",UUID.class),rs.getObject("team_id",UUID.class),
            rs.getObject("user_id",UUID.class),Invitation.Type.valueOf(rs.getString("type")),
            Invitation.Status.valueOf(rs.getString("status")),rs.getTimestamp("expires_at").toInstant())).optional();
  }

  @Override
  public void expireInvitations(UUID teamId, Instant now) {
    jdbc.sql("UPDATE team_invitation SET status='EXPIRED' WHERE team_id=:team AND status='PENDING' AND expires_at<=:now")
        .param("team",teamId).param("now",Timestamp.from(now)).update();
  }

  @Override
  public boolean pending(UUID teamId, UUID userId) {
    return jdbc.sql("SELECT EXISTS(SELECT 1 FROM team_invitation WHERE team_id=:team AND user_id=:user AND status='PENDING')")
        .param("team",teamId).param("user",userId).query(Boolean.class).single();
  }

  @Override
  public void invite(Invitation invitation) {
    jdbc.sql("INSERT INTO team_invitation(id,team_id,user_id,type,status,expires_at) VALUES (:id,:team,:user,:type,:status,:expires)")
        .param("id",invitation.id()).param("team",invitation.teamId()).param("user",invitation.userId())
        .param("type",invitation.type().name()).param("status",invitation.status().name())
        .param("expires",Timestamp.from(invitation.expiresAt())).update();
  }

  @Override
  public void setInvitationStatus(UUID id, Invitation.Status status) {
    jdbc.sql("UPDATE team_invitation SET status=:status WHERE id=:id").param("id",id).param("status",status.name()).update();
  }
}
