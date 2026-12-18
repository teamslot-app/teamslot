package ma.teamslot.match.adapter.out.persistence;

import static ma.teamslot.match.adapter.out.persistence.MatchDocuments.COLLECTION;
import static ma.teamslot.match.adapter.out.persistence.MatchDocuments.DEBUT;
import static ma.teamslot.match.adapter.out.persistence.MatchDocuments.ORGANISATEUR;
import static ma.teamslot.match.adapter.out.persistence.MatchDocuments.P_COTE;
import static ma.teamslot.match.adapter.out.persistence.MatchDocuments.STATUT;
import static ma.teamslot.match.adapter.out.persistence.MatchDocuments.VERSION;

import java.time.Instant;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.match.application.CompetitionRepository;
import ma.teamslot.match.application.Defi;
import ma.teamslot.match.application.DefiOuvert;
import ma.teamslot.match.application.MatchCompetition;
import ma.teamslot.match.application.ParticipantAvecCote;
import ma.teamslot.match.application.Resultat;
import ma.teamslot.match.domain.Match;
import org.bson.Document;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Repository;

/**
 * Port CompetitionRepository sur MongoDB (SCRUM-164, SCRUM-165). Champs facultatifs du document du match,
 * absents tant qu'ils ne servent pas : challenge, result, mvpVotes (votant -> participant élu), mvpElected,
 * noShows (participants absents, SCRUM-166).
 */
@Repository
public class MongoCompetitionRepository implements CompetitionRepository {

    static final String DEFI = "challenge";
    static final String RESULTAT = "result";
    static final String VOTES = "mvpVotes";
    static final String MVP_ELU = "mvpElected";
    static final String ABSENTS = "noShows";

    private final MongoTemplate mongo;

    public MongoCompetitionRepository(MongoTemplate mongo) {
        this.mongo = mongo;
    }

    @Override
    public Optional<MatchCompetition> verrouiller(UUID matchId) {
        Document d = mongo.findAndModify(MatchDocuments.parId(matchId), new Update().inc(VERSION, 1),
                FindAndModifyOptions.options().returnNew(true), Document.class, COLLECTION);
        return Optional.ofNullable(d).map(MongoCompetitionRepository::versCompetition);
    }

    @Override
    public Optional<MatchCompetition> lire(UUID matchId) {
        return Optional.ofNullable(mongo.findOne(MatchDocuments.parId(matchId), Document.class, COLLECTION))
                .map(MongoCompetitionRepository::versCompetition);
    }

    @Override
    public void enregistrerDefi(UUID matchId, Defi defi) {
        Update update = new Update().set(DEFI, new Document("teamId", defi.teamId().toString())
                .append("opponentTeamId", MatchDocuments.texte(defi.opponentTeamId()))
                .append("visibility", defi.visibility())
                .append("status", defi.statut())
                .append("postedAt", new Date()));
        if ("PUBLIC".equals(defi.visibility())) {
            update.set("visibility", "PUBLIC");
        }
        mongo.updateFirst(MatchDocuments.parId(matchId), update, COLLECTION);
    }

    @Override
    public void accepterDefi(UUID matchId, UUID equipeAdverse) {
        mongo.updateFirst(MatchDocuments.parId(matchId), new Update()
                .set(DEFI + ".opponentTeamId", equipeAdverse.toString())
                .set(DEFI + ".status", Defi.ACCEPTE)
                .set(DEFI + ".acceptedAt", new Date())
                .set("kind", "TEAM_VS_TEAM"), COLLECTION);
    }

    @Override
    public List<DefiOuvert> defisOuverts(java.util.Collection<UUID> equipes, Instant apres, int limite) {
        List<String> ids = equipes.stream().map(UUID::toString).toList();
        Criteria pourMoi = new Criteria().orOperator(
                Criteria.where(DEFI + ".visibility").is("PUBLIC"),
                Criteria.where(DEFI + ".opponentTeamId").in(ids));
        Query query = Query.query(new Criteria().andOperator(
                        Criteria.where(DEFI + ".status").is(Defi.EN_ATTENTE),
                        Criteria.where(STATUT).ne("CANCELLED"),
                        Criteria.where(DEBUT).gt(Date.from(apres)),
                        pourMoi))
                .with(Sort.by(DEBUT)).limit(limite);
        return mongo.find(query, Document.class, COLLECTION).stream().map(d -> {
            Defi defi = defi(d.get(DEFI, Document.class));
            return new DefiOuvert(UUID.fromString(d.getString("_id")), defi.teamId(), defi.opponentTeamId(),
                    defi.visibility(), d.getDate(DEBUT).toInstant(), MatchDocuments.uuid(d.getString("venueId")));
        }).toList();
    }

    @Override
    public void enregistrerResultat(UUID matchId, Resultat resultat) {
        Document saisies = new Document();
        resultat.saisies().forEach((cote, s) -> saisies.append(cote, new Document("scoreA", s.scoreA())
                .append("scoreB", s.scoreB()).append("by", s.par().toString())));
        mongo.updateFirst(MatchDocuments.parId(matchId), new Update().set(RESULTAT,
                new Document("status", resultat.statut()).append("scoreA", resultat.scoreA())
                        .append("scoreB", resultat.scoreB()).append("submissions", saisies)
                        .append("updatedAt", new Date())), COLLECTION);
    }

    @Override
    public void ajouterVote(UUID matchId, UUID votant, UUID candidat) {
        mongo.updateFirst(MatchDocuments.parId(matchId), new Update().push(VOTES,
                new Document("voterId", votant.toString()).append("candidateId", candidat.toString())
                        .append("votedAt", new Date())), COLLECTION);
    }

    @Override
    public List<UUID> votesAClore(Instant debutAuPlus, int limite) {
        Query query = Query.query(Criteria.where(DEBUT).lte(Date.from(debutAuPlus))
                .and(VOTES + ".0").exists(true)
                .and(MVP_ELU).ne(true))
                .with(Sort.by(DEBUT)).limit(limite);
        query.fields().include("_id");
        return mongo.find(query, Document.class, COLLECTION).stream()
                .map(d -> UUID.fromString(d.getString("_id"))).toList();
    }

    @Override
    public void marquerMvpElu(UUID matchId) {
        mongo.updateFirst(MatchDocuments.parId(matchId), new Update().set(MVP_ELU, true), COLLECTION);
    }

    @Override
    public void enregistrerAbsences(UUID matchId, List<UUID> participantIds) {
        mongo.updateFirst(MatchDocuments.parId(matchId), new Update().set(ABSENTS,
                new Document("participantIds", participantIds.stream().map(UUID::toString).toList())
                        .append("reportedAt", new Date())), COLLECTION);
    }

    @Override
    public Optional<Match> match(UUID matchId) {
        return Optional.ofNullable(mongo.findOne(MatchDocuments.parId(matchId), Document.class, COLLECTION))
                .map(MongoMatchRepository::versMatch);
    }

    static MatchCompetition versCompetition(Document d) {
        UUID id = UUID.fromString(d.getString("_id"));
        List<ParticipantAvecCote> participants = MatchDocuments.participants(d).stream()
                .map(p -> new ParticipantAvecCote(MatchDocuments.participant(id, p), p.getString(P_COTE)))
                .toList();
        Map<UUID, UUID> votes = new LinkedHashMap<>();
        List<Document> listeVotes = d.getList(VOTES, Document.class);
        if (listeVotes != null) {
            listeVotes.forEach(v -> votes.put(UUID.fromString(v.getString("voterId")),
                    UUID.fromString(v.getString("candidateId"))));
        }
        return new MatchCompetition(id, UUID.fromString(d.getString(ORGANISATEUR)), d.getString(STATUT),
                d.getString("kind"), d.getDate(DEBUT).toInstant(), participants, defi(d.get(DEFI, Document.class)),
                resultat(d.get(RESULTAT, Document.class)), votes, Boolean.TRUE.equals(d.getBoolean(MVP_ELU)),
                absents(d.get(ABSENTS, Document.class)));
    }

    private static List<UUID> absents(Document d) {
        List<String> ids = d == null ? null : d.getList("participantIds", String.class);
        return ids == null ? List.of() : ids.stream().map(UUID::fromString).toList();
    }

    private static Defi defi(Document d) {
        if (d == null) {
            return null;
        }
        return new Defi(UUID.fromString(d.getString("teamId")), MatchDocuments.uuid(d.getString("opponentTeamId")),
                d.getString("visibility"), d.getString("status"));
    }

    private static Resultat resultat(Document d) {
        if (d == null) {
            return null;
        }
        Map<String, Resultat.Saisie> saisies = new LinkedHashMap<>();
        Document liste = d.get("submissions", Document.class);
        if (liste != null) {
            liste.forEach((cote, valeur) -> {
                Document s = (Document) valeur;
                saisies.put(cote, new Resultat.Saisie(s.getInteger("scoreA"), s.getInteger("scoreB"),
                        UUID.fromString(s.getString("by"))));
            });
        }
        return new Resultat(d.getString("status"), d.getInteger("scoreA"), d.getInteger("scoreB"), saisies);
    }
}
