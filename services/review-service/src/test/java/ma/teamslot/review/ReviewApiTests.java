package ma.teamslot.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import ma.teamslot.events.EventEnvelope;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.review.adapter.in.kafka.MatchEventsListener;
import ma.teamslot.review.application.ReviewService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

/** SCRUM-166 : statistiques des joueurs (docs/api/review.yaml), calculées depuis les événements de match-service. */
@SpringBootTest
@ActiveProfiles("test")
class ReviewApiTests {

    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    @Autowired EventReader reader;
    @Autowired IdempotentProcessor processor;
    @Autowired ReviewService service;
    @Autowired JsonMapper json;

    private MockMvc mvc;
    private MatchEventsListener listener;
    private final UUID ali = UUID.randomUUID();
    private final UUID sara = UUID.randomUUID();

    @BeforeEach
    void preparer() {
        jdbc.update("DELETE FROM player_stats");
        jdbc.update("DELETE FROM review_counted");
        jdbc.update("DELETE FROM team_stats");
        jdbc.update("DELETE FROM outbox_event");
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        listener = new MatchEventsListener(reader, processor, service);
    }

    private static RequestPostProcessor appelant(UUID qui) {
        return jwt().jwt(t -> t.subject(qui.toString()));
    }

    private String evenement(String type, String producteur, Map<String, Object> data) {
        return json.writeValueAsString(EventEnvelope.of(type, producteur, data));
    }

    private void matchJoue(UUID match, UUID... joueurs) {
        listener.recevoir(evenement("match.result_confirmed", "match-service",
                Map.of("matchId", match, "scoreA", 3, "scoreB", 2, "userIds", List.of(joueurs))));
    }

    @Test
    void joueur_inconnu_zero_match_et_score_null_jamais_404() throws Exception {
        mvc.perform(get("/api/v1/players/{id}/stats", UUID.randomUUID()).with(appelant(ali)))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.matchesPlayed").value(0))
                .andExpect(jsonPath("$.reliabilityScore").isEmpty());
    }

    @Test
    void connexion_obligatoire() throws Exception {
        mvc.perform(get("/api/v1/players/{id}/stats", ali)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/players/me/stats")).andExpect(status().isUnauthorized());
    }

    @Test
    void match_joue_et_mvp_comptes_une_seule_fois_meme_si_rejoues() throws Exception {
        UUID match = UUID.randomUUID();
        String resultat = evenement("match.result_confirmed", "match-service",
                Map.of("matchId", match, "scoreA", 1, "scoreB", 0, "userIds", List.of(ali, sara)));
        listener.recevoir(resultat);
        listener.recevoir(resultat); // même événement rejoué
        // Autre événement pour le même match (ne devrait pas arriver) : toujours compté une fois.
        matchJoue(match, ali, sara);
        listener.recevoir(evenement("match.mvp_elected", "match-service",
                Map.of("matchId", match, "participantIds", List.of(UUID.randomUUID()), "userIds", List.of(ali))));
        matchJoue(UUID.randomUUID(), ali);
        matchJoue(UUID.randomUUID(), ali);

        mvc.perform(get("/api/v1/players/me/stats").with(appelant(ali)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchesPlayed").value(3))
                .andExpect(jsonPath("$.mvpCount").value(1))
                .andExpect(jsonPath("$.reliabilityScore").value(100))
                .andExpect(jsonPath("$.noShowCount").value(0));
        mvc.perform(get("/api/v1/players/{id}/stats", sara).with(appelant(ali)))
                .andExpect(jsonPath("$.matchesPlayed").value(1))
                .andExpect(jsonPath("$.reliabilityScore").isEmpty())
                .andExpect(jsonPath("$.noShowCount").doesNotExist());

        Integer publies = jdbc.queryForObject("SELECT count(*) FROM outbox_event WHERE event_type = 'player.stats_updated'",
                Integer.class);
        assertThat(publies).isEqualTo(2 + 1 + 1 + 1);
    }

    @Test
    void victoires_pour_le_cote_gagnant_seulement_et_aucune_pour_un_nul() throws Exception {
        UUID invite = UUID.randomUUID(); // dans un côté mais absent de userIds : jamais compté
        listener.recevoir(evenement("match.result_confirmed", "match-service", Map.of("matchId", UUID.randomUUID(),
                "scoreA", 1, "scoreB", 4, "userIds", List.of(ali, sara),
                "sideA", List.of(ali), "sideB", List.of(sara, invite))));
        listener.recevoir(evenement("match.result_confirmed", "match-service", Map.of("matchId", UUID.randomUUID(),
                "scoreA", 2, "scoreB", 2, "userIds", List.of(ali, sara),
                "sideA", List.of(ali), "sideB", List.of(sara))));

        mvc.perform(get("/api/v1/players/{id}/stats", sara).with(appelant(ali)))
                .andExpect(jsonPath("$.matchesPlayed").value(2))
                .andExpect(jsonPath("$.wins").value(1));
        mvc.perform(get("/api/v1/players/me/stats").with(appelant(ali)))
                .andExpect(jsonPath("$.matchesPlayed").value(2))
                .andExpect(jsonPath("$.wins").value(0));
        mvc.perform(get("/api/v1/players/{id}/stats", invite).with(appelant(ali)))
                .andExpect(jsonPath("$.wins").value(0));
    }

    @Test
    void absences_baissent_la_fiabilite_et_restent_privees() throws Exception {
        matchJoue(UUID.randomUUID(), sara);
        matchJoue(UUID.randomUUID(), sara);
        matchJoue(UUID.randomUUID(), sara);
        listener.recevoir(evenement("match.no_show", "match-service",
                Map.of("matchId", UUID.randomUUID(), "absentUserIds", List.of(sara))));

        mvc.perform(get("/api/v1/players/me/stats").with(appelant(sara)))
                .andExpect(jsonPath("$.reliabilityScore").value(75))
                .andExpect(jsonPath("$.noShowCount").value(1))
                .andExpect(jsonPath("$.lastNoShowAt").isNotEmpty());
        mvc.perform(get("/api/v1/players/{id}/stats", sara).with(appelant(ali)))
                .andExpect(jsonPath("$.reliabilityScore").value(75))
                .andExpect(jsonPath("$.noShowCount").doesNotExist())
                .andExpect(jsonPath("$.lastNoShowAt").doesNotExist());
    }

    @Test
    void evenement_d_un_autre_producteur_ignore() {
        listener.recevoir(evenement("match.result_confirmed", "team-service",
                Map.of("matchId", UUID.randomUUID(), "userIds", List.of(ali))));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM player_stats", Integer.class)).isZero();
    }

    @Test
    void requete_groupee_ordre_garde_doublons_ignores_et_20_au_plus() throws Exception {
        matchJoue(UUID.randomUUID(), sara);
        mvc.perform(get("/api/v1/players/stats").param("userIds", sara + "," + ali + "," + sara).with(appelant(ali)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].userId").value(sara.toString()))
                .andExpect(jsonPath("$.items[0].matchesPlayed").value(1))
                .andExpect(jsonPath("$.items[1].matchesPlayed").value(0));
        String vingtEtUn = IntStream.range(0, 21).mapToObj(i -> UUID.randomUUID().toString())
                .collect(Collectors.joining(","));
        mvc.perform(get("/api/v1/players/stats").param("userIds", vingtEtUn).with(appelant(ali)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/players/{id}/stats", "pas-un-uuid").with(appelant(ali)))
                .andExpect(status().isBadRequest());
    }

    // SCRUM-169 : statistiques des équipes

    @Test
    void bilan_des_equipes_victoire_nul_defaite_compte_une_fois() throws Exception {
        UUID lions = UUID.randomUUID();
        UUID atlas = UUID.randomUUID();
        UUID match1 = UUID.randomUUID();
        String gagne = evenement("match.result_confirmed", "match-service", Map.of("matchId", match1,
                "scoreA", 3, "scoreB", 1, "kind", "TEAM_VS_TEAM", "userIds", List.of(ali, sara),
                "teamA", lions, "teamB", atlas));
        listener.recevoir(gagne);
        listener.recevoir(gagne.replace(match1.toString(), match1.toString())); // rejoué : même eventId
        listener.recevoir(evenement("match.result_confirmed", "match-service", Map.of("matchId", match1,
                "scoreA", 3, "scoreB", 1, "kind", "TEAM_VS_TEAM", "userIds", List.of(ali, sara),
                "teamA", lions, "teamB", atlas))); // autre eventId, même match : compté une fois
        listener.recevoir(evenement("match.result_confirmed", "match-service", Map.of("matchId", UUID.randomUUID(),
                "scoreA", 2, "scoreB", 2, "kind", "TEAM_VS_TEAM", "userIds", List.of(ali),
                "teamA", atlas, "teamB", lions)));
        // Match entre amis : aucune équipe touchée.
        matchJoue(UUID.randomUUID(), ali);

        mvc.perform(get("/api/v1/team-stats/{id}", lions).with(appelant(ali))).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.matchesPlayed").value(2))
                .andExpect(jsonPath("$.wins").value(1))
                .andExpect(jsonPath("$.draws").value(1))
                .andExpect(jsonPath("$.losses").value(0))
                .andExpect(jsonPath("$.goalsFor").value(5))
                .andExpect(jsonPath("$.goalsAgainst").value(3));
        mvc.perform(get("/api/v1/team-stats/{id}", atlas).with(appelant(ali)))
                .andExpect(jsonPath("$.wins").value(0))
                .andExpect(jsonPath("$.losses").value(1))
                .andExpect(jsonPath("$.draws").value(1));
        mvc.perform(get("/api/v1/team-stats/{id}", UUID.randomUUID()).with(appelant(ali)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.matchesPlayed").value(0));
        mvc.perform(get("/api/v1/team-stats/{id}", lions)).andExpect(status().isUnauthorized());
    }
}
