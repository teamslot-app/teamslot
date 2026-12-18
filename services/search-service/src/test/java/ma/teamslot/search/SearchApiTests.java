package ma.teamslot.search;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.*;
import java.util.UUID;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.search.adapter.in.kafka.SearchProjection;
import ma.teamslot.search.adapter.out.match.MatchSnapshots;
import ma.teamslot.search.application.NearbySearch;
import ma.teamslot.search.domain.SearchModels.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@ActiveProfiles("test")
class SearchApiTests {
    @Autowired WebApplicationContext context;
    @Autowired NearbySearch index;
    @Autowired JdbcTemplate jdbc;
    @Autowired EventReader reader;
    @Autowired IdempotentProcessor processor;
    MockMvc mvc;

    @BeforeEach
    void setup() {
        jdbc.update("DELETE FROM search_match");
        jdbc.update("DELETE FROM search_venue");
        mvc=MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    private UUID venue(String name,double lat,double lon) {
        UUID id=UUID.randomUUID();
        index.project(new Venue(id,name,lat,lon,new Money(15000,"MAD"),true,Instant.now()));
        return id;
    }

    @Test
    void publicVenuesAreOrderedPaginatedAndCached() throws Exception {
        UUID near=venue("Proche",31.63,-8.0);
        venue("Deuxième",31.64,-8.0);
        venue("Loin",33.59,-7.6);
        mvc.perform(get("/api/v1/search/venues").param("lat","31.63").param("lon","-8")
                .param("radius","5000").param("size","1"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","max-age=30, public"))
                .andExpect(jsonPath("$.totalElements").value(2)).andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].venueId").value(near.toString()))
                .andExpect(jsonPath("$.content[0].distanceMeters").value(0))
                .andExpect(jsonPath("$.content[0].pricePerHour.currency").value("MAD"));
        mvc.perform(get("/api/v1/search/venues").param("lat","31.63").param("lon","-8")
                .param("page","10").param("size","1")).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content.length()").value(0));
    }

    @Test
    void distanceWorksAcrossInternationalDateLine() throws Exception {
        UUID across=venue("Across",0,-179.99);
        venue("Far",0,-179);
        mvc.perform(get("/api/v1/search/venues").param("lat","0").param("lon","179.99").param("radius","3000"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].venueId").value(across.toString()));
    }

    @Test
    void matchesExcludeClosedPastAndStaleSnapshots() throws Exception {
        UUID v=venue("Terrain",31.63,-8);
        UUID open=UUID.randomUUID(), closed=UUID.randomUUID();
        Instant start=LocalDate.now(ZoneId.of("Africa/Casablanca")).plusDays(2).atTime(18,0)
                .atZone(ZoneId.of("Africa/Casablanca")).toInstant();
        index.project(new MatchSnapshot(open,2,true,v,start,2,10));
        index.project(new MatchSnapshot(open,1,true,v,start,7,10));
        index.project(new MatchSnapshot(closed,4,false,null,null,0,0));
        index.project(new MatchSnapshot(closed,3,true,v,start,6,10));
        index.project(new MatchSnapshot(UUID.randomUUID(),1,true,v,Instant.now().minusSeconds(3600),3,10));
        String result=mvc.perform(get("/api/v1/search/matches/open").param("lat","31.63").param("lon","-8"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].matchId").value(open.toString()))
                .andExpect(jsonPath("$.content[0].openSpots").value(2))
                .andExpect(jsonPath("$.content[0].latitude").value(31.63))
                .andExpect(jsonPath("$.content[0].longitude").value(-8.0)).andReturn().getResponse().getContentAsString();
        assertThat(result).doesNotContain("ownerId","userId","participants","visibility");
        index.project(new MatchSnapshot(open,3,false,null,null,0,0));
        mvc.perform(get("/api/v1/search/matches/open").param("lat","31.63").param("lon","-8"))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void rejectsInvalidCoordinatesRadiusSizeAndDate() throws Exception {
        mvc.perform(get("/api/v1/search/venues").param("lat","NaN").param("lon","0")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/search/venues").param("lat","0").param("lon","181")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/search/venues").param("lat","0").param("lon","0").param("radius","20001")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/search/venues").param("lat","0").param("lon","0").param("size","51")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/search/matches/open").param("lat","0").param("lon","0").param("date",LocalDate.now().plusDays(32).toString()))
                .andExpect(status().isBadRequest());
    }

    @Test
    void kafkaVenueProjectionDoesNotPersistOwnerAndMatchProjectionUsesCurrentState() throws Exception {
        UUID v=UUID.randomUUID(), match=UUID.randomUUID(), owner=UUID.randomUUID();
        MatchSnapshots snapshots=mock(MatchSnapshots.class);
        SearchProjection projection=new SearchProjection(reader,processor,index,snapshots);
        String venueData="""
            {"venueId":"%s","ownerId":"%s","name":"Events","latitude":31.63,"longitude":-8,
            "pricePerHour":{"amount":19000,"currency":"MAD"},"acceptsOnSitePayment":true}
            """.formatted(v,owner);
        String venueEvent=event("venue.created","venue-service",venueData);
        projection.consume(venueEvent,"venue.created");
        projection.consume(venueEvent,"venue.created");
        when(snapshots.read(match)).thenReturn(new MatchSnapshot(match,4,true,v,Instant.now().plusSeconds(86400),1,10));
        projection.consume(event("match.join_accepted","match-service","{\"matchId\":\""+match+"\"}"),"match.join_accepted");
        String result=mvc.perform(get("/api/v1/search/matches/open").param("lat","31.63").param("lon","-8"))
                .andExpect(jsonPath("$.totalElements").value(1)).andReturn().getResponse().getContentAsString();
        assertThat(result).doesNotContain(owner.toString());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM search_venue",Long.class)).isEqualTo(1);
    }

    private String event(String type,String producer,String data) {
        return """
            {"eventId":"%s","type":"%s","version":1,"occurredAt":"%s","producer":"%s","data":%s}
            """.formatted(UUID.randomUUID(),type,Instant.now(),producer,data);
    }
}
