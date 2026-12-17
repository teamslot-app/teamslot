package ma.teamslot.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import ma.teamslot.events.EventEnvelope;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.messaging.adapter.in.kafka.MatchProjection;
import ma.teamslot.messaging.application.ChatService;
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
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@ActiveProfiles("test")
class ChatApiTests {
  @Autowired WebApplicationContext context;
  @Autowired ChatService chat;
  @Autowired JdbcTemplate jdbc;
  @Autowired EventReader reader;
  @Autowired IdempotentProcessor processor;
  @Autowired JsonMapper json;
  private MockMvc mvc;
  private final UUID match=UUID.randomUUID(), owner=UUID.randomUUID(), member=UUID.randomUUID(), outsider=UUID.randomUUID();

  @BeforeEach
  void setup(){
    jdbc.update("DELETE FROM chat_message");
    jdbc.update("DELETE FROM chat_member");
    jdbc.update("DELETE FROM conversation");
    jdbc.update("DELETE FROM processed_event");
    mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    chat.project(match,owner,Instant.now());
    chat.project(match,member,Instant.now());
  }

  @Test
  void participantAuthorizationAndNoStore() throws Exception {
    mvc.perform(get("/api/v1/matches/{id}/messages",match)).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(outsider.toString()))))
        .andExpect(status().isForbidden()).andExpect(jsonPath("$.type").value("https://teamslot.app/problems/not-match-participant"));
    mvc.perform(post("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(outsider.toString())))
        .contentType(MediaType.APPLICATION_JSON).content(body(UUID.randomUUID(),"private"))).andExpect(status().isForbidden());
    mvc.perform(get("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
    mvc.perform(get("/api/v1/conversations").with(jwt().jwt(t->t.subject(outsider.toString()))))
        .andExpect(jsonPath("$.items.length()").value(0));
  }

  @Test
  void retryIsIdempotentAndContentChangeConflicts() throws Exception {
    UUID client=UUID.randomUUID();
    String first=send(owner,client,"<b>Texte</b>",201);
    String second=send(owner,client,"<b>Texte</b>",200);
    assertThat(second).isEqualTo(first);
    send(owner,client,"modifié",409);
    assertThat(jdbc.queryForObject("SELECT count(*) FROM chat_message",Integer.class)).isEqualTo(1);
    mvc.perform(get("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(jsonPath("$.items[0].content").value("<b>Texte</b>"));
  }

  @Test
  void cursorAndReadMarkersAreScopedAndMonotonic() throws Exception {
    String first=send(owner,UUID.randomUUID(),"premier",201);
    String second=send(owner,UUID.randomUUID(),"deuxième",201);
    String page=mvc.perform(get("/api/v1/matches/{id}/messages",match).param("limit","1").with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(second))
        .andReturn().getResponse().getContentAsString();
    String older=JsonPath.read(page,"$.olderCursor");
    mvc.perform(get("/api/v1/matches/{id}/messages",match).param("before",older).with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(jsonPath("$.items[0].id").value(first));
    mvc.perform(get("/api/v1/conversations").with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(jsonPath("$.items[0].unreadCount").value(2));
    mark(second);mark(first);
    mvc.perform(get("/api/v1/conversations").with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(jsonPath("$.items[0].unreadCount").value(0));
    mvc.perform(get("/api/v1/matches/{id}/messages",match).param("before","invalid").with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(status().isBadRequest());
  }

  @Test
  void projectionConsumesOwnerAndAccountOnlyOnce() throws Exception {
    UUID otherMatch=UUID.randomUUID();
    MatchProjection listener=new MatchProjection(reader,processor,chat);
    String event=json.writeValueAsString(EventEnvelope.of("match.created","match-service",Map.of("matchId",otherMatch,"ownerId",outsider)));
    listener.consume(event,"match.created");
    listener.consume(event,"match.created");
    assertThat(jdbc.queryForObject("SELECT count(*) FROM chat_member WHERE match_id=?",Integer.class,otherMatch)).isEqualTo(1);
    listener.consume(json.writeValueAsString(EventEnvelope.of("match.participant_added","match-service",
        Map.of("matchId",otherMatch,"participantId",UUID.randomUUID(),"guestName","invité"))),"match.participant_added");
    mvc.perform(get("/api/v1/matches/{id}/messages",otherMatch).with(jwt().jwt(t->t.subject(outsider.toString()))))
        .andExpect(status().isOk());
    mvc.perform(get("/api/v1/matches/{id}/messages",otherMatch).with(jwt().jwt(t->t.subject(member.toString()))))
        .andExpect(status().isForbidden());
  }

  @Test
  void rateLimitAndBodyValidation() throws Exception {
    for(int i=0;i<10;i++)send(owner,UUID.randomUUID(),"message "+i,201);
    mvc.perform(post("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(owner.toString())))
        .contentType(MediaType.APPLICATION_JSON).content(body(UUID.randomUUID(),"spam")))
        .andExpect(status().isTooManyRequests()).andExpect(header().string("Retry-After","10"));
    mvc.perform(post("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(member.toString())))
        .contentType(MediaType.APPLICATION_JSON).content(body(UUID.randomUUID()," "))).andExpect(status().isBadRequest());
    mvc.perform(post("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(member.toString())))
        .contentType(MediaType.APPLICATION_JSON).content("{\"clientMessageId\":\""+UUID.randomUUID()+"\",\"content\":\"test\",\"senderId\":\""+owner+"\"}"))
        .andExpect(status().isBadRequest());
  }

  private String send(UUID actor,UUID client,String content,int statusCode)throws Exception{
    String result=mvc.perform(post("/api/v1/matches/{id}/messages",match).with(jwt().jwt(t->t.subject(actor.toString())))
        .contentType(MediaType.APPLICATION_JSON).content(body(client,content))).andExpect(status().is(statusCode))
        .andReturn().getResponse().getContentAsString();
    return statusCode<300?JsonPath.read(result,"$.id"):null;
  }
  private String body(UUID id,String content)throws Exception{return json.writeValueAsString(Map.of("clientMessageId",id,"content",content));}
  private void mark(String id)throws Exception{
    mvc.perform(post("/api/v1/matches/{id}/read",match).with(jwt().jwt(t->t.subject(member.toString())))
        .contentType(MediaType.APPLICATION_JSON).content("{\"upToMessageId\":\""+id+"\"}")).andExpect(status().isNoContent());
  }
}
