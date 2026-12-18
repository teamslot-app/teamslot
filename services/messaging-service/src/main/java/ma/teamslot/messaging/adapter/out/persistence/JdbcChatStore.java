package ma.teamslot.messaging.adapter.out.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.messaging.application.ChatStore;
import ma.teamslot.messaging.domain.ChatModels.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcChatStore implements ChatStore {
  private final JdbcClient jdbc;
  public JdbcChatStore(JdbcClient jdbc) { this.jdbc=jdbc; }

  @Override
  public void project(UUID match, UUID user, Instant eventTime) {
    jdbc.sql("INSERT INTO conversation(match_id,last_activity) VALUES (:match,:time) ON CONFLICT DO NOTHING")
        .param("match",match).param("time",Timestamp.from(eventTime)).update();
    if (user != null) {
      jdbc.sql("INSERT INTO chat_member(match_id,user_id) VALUES (:match,:user) ON CONFLICT DO NOTHING")
          .param("match",match).param("user",user).update();
    }
  }

  @Override
  public boolean exists(UUID match) {
    return jdbc.sql("SELECT EXISTS(SELECT 1 FROM conversation WHERE match_id=:match)")
        .param("match",match).query(Boolean.class).single();
  }

  @Override
  public boolean member(UUID match,UUID user) {
    return jdbc.sql("SELECT EXISTS(SELECT 1 FROM chat_member WHERE match_id=:match AND user_id=:user)")
        .param("match",match).param("user",user).query(Boolean.class).single();
  }

  @Override
  public void lockSender(UUID sender) {
    jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(CAST(:sender AS text),0))")
        .param("sender",sender).query((rs,n) -> true).single();
  }

  @Override
  public void lockConversation(UUID match) {
    jdbc.sql("SELECT match_id FROM conversation WHERE match_id=:match FOR UPDATE")
        .param("match",match).query(UUID.class).single();
  }

  @Override
  public Optional<StoredMessage> existing(UUID sender,UUID clientMessageId) {
    return jdbc.sql("SELECT * FROM chat_message WHERE sender_id=:sender AND client_message_id=:client")
        .param("sender",sender).param("client",clientMessageId).query(JdbcChatStore::map).optional();
  }

  @Override
  public long sentSince(UUID sender,Instant since) {
    return jdbc.sql("SELECT count(*) FROM chat_message WHERE sender_id=:sender AND sent_at>=:since")
        .param("sender",sender).param("since",Timestamp.from(since)).query(Long.class).single();
  }

  @Override
  public StoredMessage insert(UUID match,UUID sender,UUID clientMessageId,String content,Instant time) {
    StoredMessage result = jdbc.sql("""
        INSERT INTO chat_message(id,client_message_id,match_id,sender_id,content,sent_at)
        VALUES (:id,:client,:match,:sender,:content,:time) RETURNING *
        """).param("id",UUID.randomUUID()).param("client",clientMessageId).param("match",match)
        .param("sender",sender).param("content",content).param("time",Timestamp.from(time))
        .query(JdbcChatStore::map).single();
    jdbc.sql("UPDATE conversation SET last_activity=GREATEST(last_activity,:time) WHERE match_id=:match")
        .param("time",Timestamp.from(time)).param("match",match).update();
    return result;
  }

  @Override
  public List<StoredMessage> history(UUID match,Long sequence,boolean after,int limit) {
    String comparison=after?" AND seq>:seq":" AND seq<:seq";
    String direction=after?" ORDER BY seq ASC":" ORDER BY seq DESC";
    var query=jdbc.sql("SELECT * FROM chat_message WHERE match_id=:match"+(sequence==null?"":comparison)+direction+" LIMIT :limit")
        .param("match",match).param("limit",limit);
    if(sequence!=null)query=query.param("seq",sequence);
    return query.query(JdbcChatStore::map).list();
  }

  @Override
  public boolean olderThan(UUID match,long seq) {
    return jdbc.sql("SELECT EXISTS(SELECT 1 FROM chat_message WHERE match_id=:match AND seq<:seq)")
        .param("match",match).param("seq",seq).query(Boolean.class).single();
  }

  @Override
  public Optional<Long> sequence(UUID match,UUID message) {
    return jdbc.sql("SELECT seq FROM chat_message WHERE match_id=:match AND id=:message")
        .param("match",match).param("message",message).query(Long.class).optional();
  }

  @Override
  public boolean markRead(UUID match,UUID actor,long seq) {
    return jdbc.sql("UPDATE chat_member SET last_read=:seq WHERE match_id=:match AND user_id=:actor AND last_read<:seq")
        .param("seq",seq).param("match",match).param("actor",actor).update()>0;
  }

  @Override
  public List<Conversation> conversations(UUID actor,Instant before,UUID beforeMatch,int limit) {
    String sql="""
        SELECT c.match_id,c.last_activity,m.sender_id,m.content,m.sent_at,
          (SELECT count(*) FROM chat_message x
           WHERE x.match_id=c.match_id AND x.seq>p.last_read AND x.sender_id<>:actor) AS unread
        FROM chat_member p JOIN conversation c ON c.match_id=p.match_id
        LEFT JOIN LATERAL (SELECT sender_id,content,sent_at FROM chat_message
          WHERE match_id=c.match_id ORDER BY seq DESC LIMIT 1) m ON true
        WHERE p.user_id=:actor
        """;
    if(before!=null)sql+=" AND (c.last_activity,c.match_id)<(:before,:beforeMatch)";
    var query=jdbc.sql(sql+" ORDER BY c.last_activity DESC,c.match_id DESC LIMIT :limit")
        .param("actor",actor).param("limit",limit);
    if(before!=null)query=query.param("before",Timestamp.from(before)).param("beforeMatch",beforeMatch);
    return query.query((rs,n)->{
      UUID sender=rs.getObject("sender_id",UUID.class);
      String text=rs.getString("content");
      Preview preview=sender==null?null:new Preview(sender,text.substring(0,text.offsetByCodePoints(0,Math.min(100,text.codePointCount(0,text.length())))),rs.getTimestamp("sent_at").toInstant());
      return new Conversation(rs.getObject("match_id",UUID.class),preview,rs.getLong("unread"),rs.getTimestamp("last_activity").toInstant());
    }).list();
  }

  private static StoredMessage map(ResultSet rs,int row) throws SQLException {
    return new StoredMessage(rs.getLong("seq"),new Message(rs.getObject("id",UUID.class),
        rs.getObject("client_message_id",UUID.class),rs.getObject("match_id",UUID.class),
        rs.getObject("sender_id",UUID.class),rs.getString("content"),rs.getTimestamp("sent_at").toInstant()));
  }
}
