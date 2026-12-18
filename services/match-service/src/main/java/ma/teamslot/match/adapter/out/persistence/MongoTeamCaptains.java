package ma.teamslot.match.adapter.out.persistence;

import java.util.Optional;
import java.util.UUID;
import ma.teamslot.match.application.TeamCaptains;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Repository;

/** SCRUM-164 : collection team_captains (_id = équipe, captainId), alimentée par les événements de team-service. */
@Repository
public class MongoTeamCaptains implements TeamCaptains {

    static final String COLLECTION = "team_captains";

    private final MongoTemplate mongo;

    public MongoTeamCaptains(MongoTemplate mongo) {
        this.mongo = mongo;
    }

    @Override
    public Optional<UUID> capitaine(UUID teamId) {
        Document d = mongo.findOne(Query.query(Criteria.where("_id").is(teamId.toString())), Document.class, COLLECTION);
        return Optional.ofNullable(d).map(e -> UUID.fromString(e.getString("captainId")));
    }

    @Override
    public java.util.List<UUID> equipesDe(UUID capitaine) {
        return mongo.find(Query.query(Criteria.where("captainId").is(capitaine.toString())), Document.class, COLLECTION)
                .stream().map(d -> UUID.fromString(d.getString("_id"))).toList();
    }

    @Override
    public void definir(UUID teamId, UUID capitaine) {
        mongo.upsert(Query.query(Criteria.where("_id").is(teamId.toString())),
                new Update().set("captainId", capitaine.toString()), COLLECTION);
    }
}
