package ma.teamslot.search.adapter.out.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import ma.teamslot.search.application.NearbySearch;
import ma.teamslot.search.domain.SearchModels.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcNearbySearch implements NearbySearch {
    private static final String VENUES = """
        WITH candidates AS (
          SELECT v.*, 12742000.0 * asin(sqrt(least(1.0, greatest(0.0,
            power(sin(radians((latitude-:lat)/2.0)),2) +
            cos(radians(:lat)) * cos(radians(latitude)) *
            power(sin(radians((longitude-:lon)/2.0)),2))))) AS distance
          FROM search_venue v
          WHERE latitude BETWEEN :minLat AND :maxLat
        )
        """;
    private static final String MATCHES = """
        FROM candidates v JOIN search_match m ON m.venue_id=v.venue_id
        WHERE v.distance <= :radius AND m.available
          AND m.starts_at >= :fromTime AND m.starts_at < :untilTime
        """;
    private final JdbcClient jdbc;

    public JdbcNearbySearch(JdbcClient jdbc) { this.jdbc = jdbc; }

    @Override
    public Page<VenueResult> venues(Nearby query) {
        var params = parameters(query);
        long count = jdbc.sql(VENUES + "SELECT count(*) FROM candidates WHERE distance <= :radius")
                .params(params).query(Long.class).single();
        var results = jdbc.sql(VENUES + """
                SELECT * FROM candidates WHERE distance <= :radius
                ORDER BY distance,venue_id LIMIT :size OFFSET :offset
                """).params(params).query((r,n) -> new VenueResult(
                r.getObject("venue_id",UUID.class),r.getString("name"),r.getDouble("latitude"),
                r.getDouble("longitude"),(int)Math.round(r.getDouble("distance")),
                new Money(r.getLong("price_amount"),r.getString("currency")),r.getBoolean("on_site"))).list();
        return new Page<>(results,query.page(),query.size(),count);
    }

    @Override
    public Page<OpenMatchResult> matches(Nearby query,Instant from,Instant until) {
        var params = parameters(query);
        params.put("fromTime",Timestamp.from(from));
        params.put("untilTime",Timestamp.from(until));
        long count = jdbc.sql(VENUES + "SELECT count(*) " + MATCHES)
                .params(params).query(Long.class).single();
        var results = jdbc.sql(VENUES + """
                SELECT m.match_id,m.venue_id,v.name,v.latitude,v.longitude,m.starts_at,m.open_spots,m.max_players,v.distance
                """ + MATCHES + " ORDER BY v.distance,m.starts_at,m.match_id LIMIT :size OFFSET :offset")
                .params(params).query((r,n) -> new OpenMatchResult(
                r.getObject("match_id",UUID.class),r.getObject("venue_id",UUID.class),r.getString("name"),
                r.getDouble("latitude"),r.getDouble("longitude"),r.getTimestamp("starts_at").toInstant(),r.getInt("open_spots"),r.getInt("max_players"),
                (int)Math.round(r.getDouble("distance")))).list();
        return new Page<>(results,query.page(),query.size(),count);
    }

    private static Map<String,Object> parameters(Nearby query) {
        var params = new HashMap<String,Object>();
        params.put("lat",query.lat());
        params.put("lon",query.lon());
        params.put("minLat",query.lat()-query.latitudeDelta());
        params.put("maxLat",query.lat()+query.latitudeDelta());
        params.put("radius",query.radius());
        params.put("size",query.size());
        params.put("offset",query.offset());
        return params;
    }

    @Override
    public void project(Venue v) {
        jdbc.sql("""
            INSERT INTO search_venue(venue_id,name,latitude,longitude,price_amount,currency,on_site,updated_at)
            VALUES(:id,:name,:lat,:lon,:amount,:currency,:site,:time)
            ON CONFLICT(venue_id) DO UPDATE SET name=EXCLUDED.name,latitude=EXCLUDED.latitude,
                longitude=EXCLUDED.longitude,price_amount=EXCLUDED.price_amount,currency=EXCLUDED.currency,
                on_site=EXCLUDED.on_site,updated_at=EXCLUDED.updated_at
            WHERE search_venue.updated_at < EXCLUDED.updated_at
            """).param("id",v.venueId()).param("name",v.name()).param("lat",v.latitude()).param("lon",v.longitude())
            .param("amount",v.pricePerHour().amount()).param("currency",v.pricePerHour().currency())
            .param("site",v.acceptsOnSitePayment()).param("time",Timestamp.from(v.updatedAt())).update();
    }

    @Override
    public void project(MatchSnapshot m) {
        jdbc.sql("""
            INSERT INTO search_match(match_id,revision,available,venue_id,starts_at,open_spots,max_players)
            VALUES(:id,:rev,:available,:venue,:start,:spots,:max)
            ON CONFLICT(match_id) DO UPDATE SET revision=EXCLUDED.revision,available=EXCLUDED.available,
                venue_id=EXCLUDED.venue_id,starts_at=EXCLUDED.starts_at,open_spots=EXCLUDED.open_spots,
                max_players=EXCLUDED.max_players WHERE search_match.revision < EXCLUDED.revision
            """).param("id",m.matchId()).param("rev",m.revision()).param("available",m.available())
            .param("venue",m.venueId()).param("start",m.startsAt()==null?null:Timestamp.from(m.startsAt()))
            .param("spots",m.openSpots()).param("max",m.maxPlayers()).update();
    }

    @Override
    public void remove(UUID matchId) {
        jdbc.sql("DELETE FROM search_match WHERE match_id=:id").param("id",matchId).update();
    }
}
