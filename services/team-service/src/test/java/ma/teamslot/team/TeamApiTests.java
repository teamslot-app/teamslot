package ma.teamslot.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@ActiveProfiles("test")
class TeamApiTests {
  private static final UUID CAPTAIN = UUID.randomUUID();
  private static final UUID PLAYER = UUID.randomUUID();
  private static final UUID OUTSIDER = UUID.randomUUID();

  @Autowired WebApplicationContext context;
  @Autowired JdbcTemplate jdbc;
  private MockMvc mvc;

  @BeforeEach
  void setup() {
    jdbc.update("DELETE FROM team_invitation");
    jdbc.update("DELETE FROM team_member");
    jdbc.update("DELETE FROM team");
    jdbc.update("DELETE FROM outbox_event");
    mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
  }

  @Test
  void creationAndMembershipInMultipleTeams() throws Exception {
    String first = create(CAPTAIN);
    String second = create(PLAYER);
    String invitation = invite(first,CAPTAIN,PLAYER);
    mvc.perform(post("/api/v1/invitations/{id}/accept",invitation).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isOk()).andExpect(jsonPath("$.members.length()").value(2));
    mvc.perform(get("/api/v1/teams/{id}",second).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isOk()).andExpect(jsonPath("$.members[0].role").value("CAPTAIN"));
    assertThat(jdbc.queryForObject("SELECT count(*) FROM team_member WHERE user_id=? AND left_at IS NULL",Integer.class,PLAYER)).isEqualTo(2);
    assertThat(jdbc.queryForList("SELECT event_type FROM outbox_event",String.class))
        .contains("team.created","team.invitation_sent","team.member_joined");
  }

  @Test
  void memberCannotInviteOrDeclareCaptainAndOutsiderCannotAccept() throws Exception {
    String team=create(CAPTAIN);
    String invitation=invite(team,CAPTAIN,PLAYER);
    mvc.perform(post("/api/v1/invitations/{id}/accept",invitation).with(jwt().jwt(t -> t.subject(OUTSIDER.toString()))))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/v1/invitations/{id}/accept",invitation).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isOk());
    mvc.perform(post("/api/v1/teams/{id}/invitations",team).with(jwt().jwt(t -> t.subject(PLAYER.toString())))
        .contentType(MediaType.APPLICATION_JSON).content(user(OUTSIDER))).andExpect(status().isForbidden());
    mvc.perform(post("/api/v1/teams/{id}/captain",team).with(jwt().jwt(t -> t.subject(PLAYER.toString())))
        .contentType(MediaType.APPLICATION_JSON).content(user(PLAYER))).andExpect(status().isForbidden());
    mvc.perform(post("/api/v1/invitations/{id}/accept",invitation).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isConflict());
  }

  @Test
  void declineAndReinvite() throws Exception {
    String team=create(CAPTAIN);
    String invitation=invite(team,CAPTAIN,PLAYER);
    mvc.perform(post("/api/v1/teams/{id}/invitations",team).with(jwt().jwt(t -> t.subject(CAPTAIN.toString())))
        .contentType(MediaType.APPLICATION_JSON).content(user(PLAYER))).andExpect(status().isConflict());
    mvc.perform(post("/api/v1/invitations/{id}/decline",invitation).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isNoContent());
    String second=invite(team,CAPTAIN,PLAYER);
    assertThat(second).isNotEqualTo(invitation);
    mvc.perform(get("/api/v1/teams/{id}",team).with(jwt().jwt(t -> t.subject(CAPTAIN.toString()))))
        .andExpect(jsonPath("$.members.length()").value(1));
  }

  @Test
  void joinRequestAndCaptainSuccession() throws Exception {
    String team = create(CAPTAIN);
    String request = JsonPath.read(mvc.perform(post("/api/v1/teams/{id}/join-requests",team)
        .with(jwt().jwt(t -> t.subject(PLAYER.toString())))).andExpect(status().isCreated())
        .andReturn().getResponse().getContentAsString(),"$.id");
    mvc.perform(post("/api/v1/invitations/{id}/accept",request).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isForbidden());
    mvc.perform(post("/api/v1/invitations/{id}/accept",request).with(jwt().jwt(t -> t.subject(CAPTAIN.toString()))))
        .andExpect(status().isOk());
    mvc.perform(post("/api/v1/teams/{id}/leave",team).with(jwt().jwt(t -> t.subject(CAPTAIN.toString()))))
        .andExpect(status().isNoContent());
    mvc.perform(get("/api/v1/teams/{id}",team).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(jsonPath("$.members[0].userId").value(PLAYER.toString()))
        .andExpect(jsonPath("$.members[0].role").value("CAPTAIN"));
    mvc.perform(post("/api/v1/teams/{id}/leave",team).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isNoContent());
    mvc.perform(get("/api/v1/teams/{id}",team).with(jwt().jwt(t -> t.subject(CAPTAIN.toString()))))
        .andExpect(jsonPath("$.status").value("ARCHIVED")).andExpect(jsonPath("$.members.length()").value(0));
  }

  @Test
  void listsOnlyOwnTeamsAndActionableInvitations() throws Exception {
    String own=create(CAPTAIN);
    String other=create(OUTSIDER);
    String invitation=invite(own,CAPTAIN,PLAYER);
    mvc.perform(get("/api/v1/teams").with(jwt().jwt(t -> t.subject(CAPTAIN.toString()))))
        .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
        .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(own));
    mvc.perform(get("/api/v1/teams").with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(jsonPath("$.length()").value(0));
    mvc.perform(get("/api/v1/invitations").with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
        .andExpect(jsonPath("$[0].id").value(invitation));
    mvc.perform(get("/api/v1/invitations").with(jwt().jwt(t -> t.subject(OUTSIDER.toString()))))
        .andExpect(jsonPath("$.length()").value(0));
    mvc.perform(post("/api/v1/teams/{id}/join-requests",other)
        .with(jwt().jwt(t -> t.subject(PLAYER.toString())))).andExpect(status().isCreated());
    mvc.perform(get("/api/v1/invitations").with(jwt().jwt(t -> t.subject(OUTSIDER.toString()))))
        .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].type").value("JOIN_REQUEST"));
    mvc.perform(post("/api/v1/invitations/{id}/accept",invitation)
        .with(jwt().jwt(t -> t.subject(PLAYER.toString())))).andExpect(status().isOk());
    mvc.perform(get("/api/v1/teams").with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(own));
    mvc.perform(get("/api/v1/invitations").with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(jsonPath("$.length()").value(0));
    mvc.perform(get("/api/v1/teams")).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/invitations")).andExpect(status().isUnauthorized());
  }

  @Test
  void anonymousAndInvalidTeamRequestsAreRejected() throws Exception {
    mvc.perform(post("/api/v1/teams").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Team\"}"))
        .andExpect(status().isUnauthorized());
    mvc.perform(post("/api/v1/teams").with(jwt().jwt(t -> t.subject(CAPTAIN.toString())))
        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"x\"}")).andExpect(status().isBadRequest());
  }

  @Test
  void expiredInvitationCannotBeAcceptedAndCanBeRecreated() throws Exception {
    String team=create(CAPTAIN);
    String invitation=invite(team,CAPTAIN,PLAYER);
    jdbc.update("UPDATE team_invitation SET expires_at=now()-interval '1 second' WHERE id=?",UUID.fromString(invitation));
    mvc.perform(post("/api/v1/invitations/{id}/accept",invitation).with(jwt().jwt(t -> t.subject(PLAYER.toString()))))
        .andExpect(status().isConflict());
    assertThat(invite(team,CAPTAIN,PLAYER)).isNotEqualTo(invitation);
  }

  private String create(UUID actor) throws Exception {
    return JsonPath.read(mvc.perform(post("/api/v1/teams").with(jwt().jwt(t -> t.subject(actor.toString())))
        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Team test\",\"city\":\"Casablanca\"}"))
        .andExpect(status().isCreated()).andExpect(jsonPath("$.createdBy").value(actor.toString()))
        .andExpect(jsonPath("$.members[0].role").value("CAPTAIN"))
        .andReturn().getResponse().getContentAsString(),"$.id");
  }

  private String invite(String team, UUID actor, UUID target) throws Exception {
    return JsonPath.read(mvc.perform(post("/api/v1/teams/{id}/invitations",team)
        .with(jwt().jwt(t -> t.subject(actor.toString()))).contentType(MediaType.APPLICATION_JSON).content(user(target)))
        .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
  }

  private String user(UUID id) { return "{\"userId\":\""+id+"\"}"; }
}
