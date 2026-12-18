package ma.teamslot.match;

import static ma.teamslot.match.MatchCreationTests.appelant;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import ma.teamslot.match.application.MvpService;
import ma.teamslot.match.application.TeamCaptains;
import ma.teamslot.match.application.TeamCaptainsProjection;
import org.bson.Document;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;

/** SCRUM-164 (défis) et SCRUM-165 (score, vote du MVP), un test par règle. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(MongoDeTest.class)
class CompetitionTests {

    @Autowired MockMvc mvc;
    @Autowired MongoTemplate mongo;
    @Autowired TeamCaptains capitaines;
    @Autowired MvpService mvp;
    @Autowired TeamCaptainsProjection projection;

    private UUID organisateur;
    private UUID equipeA;
    private UUID equipeB;
    private UUID capitaineB;

    @BeforeEach
    void preparer() {
        donnees().vider();
        mongo.remove(new Query(), "team_captains");
        organisateur = UUID.randomUUID();
        capitaineB = UUID.randomUUID();
        equipeA = UUID.randomUUID();
        equipeB = UUID.randomUUID();
        capitaines.definir(equipeA, organisateur);
        capitaines.definir(equipeB, capitaineB);
    }

    private DonneesMongo donnees() {
        return new DonneesMongo(mongo);
    }

    private UUID matchDans(Duration ecart) {
        return donnees().creerMatch(organisateur, "CONFIRMED", Instant.now().plus(ecart), 0);
    }

    private ResultActions poster(UUID qui, String chemin, String corps) throws Exception {
        return mvc.perform(post(chemin).with(appelant(qui)).contentType(MediaType.APPLICATION_JSON).content(corps));
    }

    private ResultActions defier(UUID qui, UUID match, String corps) throws Exception {
        return poster(qui, "/api/v1/matches/" + match + "/challenge", corps);
    }

    private ResultActions accepter(UUID qui, UUID match, UUID equipe) throws Exception {
        return poster(qui, "/api/v1/matches/" + match + "/challenge/accept", "{\"teamId\":\"" + equipe + "\"}");
    }

    private ResultActions score(UUID qui, UUID match, int a, int b) throws Exception {
        return poster(qui, "/api/v1/matches/" + match + "/result", "{\"scoreA\":" + a + ",\"scoreB\":" + b + "}");
    }

    private ResultActions voter(UUID qui, UUID match, String candidat) throws Exception {
        return poster(qui, "/api/v1/matches/" + match + "/mvp-votes", "{\"candidateParticipantId\":\"" + candidat + "\"}");
    }

    private String defiDirect() {
        return "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"PRIVATE\",\"opponentTeamId\":\"" + equipeB + "\"}";
    }

    private List<String> types(UUID match) {
        return donnees().evenementsDe(match).stream().map(e -> e.getString("eventType")).toList();
    }

    private JsonNode donnees(UUID match, String type) {
        Document evenement = donnees().evenementsDe(match).stream().filter(e -> type.equals(e.getString("eventType")))
                .findFirst().orElseThrow();
        return DonneesMongo.payload(evenement).get("data");
    }

    /** Identifiant du participant (élément du tableau) qui porte ce compte ou ce surnom. */
    private String participant(UUID match, UUID compte, String surnom) {
        return donnees().match(match).getList("participants", Document.class).stream()
                .filter(p -> compte != null ? compte.toString().equals(p.getString("userId"))
                        : surnom.equals(p.getString("guestName")))
                .findFirst().orElseThrow().getString("id");
    }

    // SCRUM-164 : défis

    @Test
    void defi_direct_puis_acceptation_par_le_capitaine_adverse() throws Exception {
        UUID match = matchDans(Duration.ofDays(2));
        defier(organisateur, match, defiDirect()).andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("FRIENDLY"));
        accepter(capitaineB, match, equipeB).andExpect(status().isOk())
                .andExpect(jsonPath("$.kind").value("TEAM_VS_TEAM"));

        assertThat(types(match)).containsExactly("match.challenge_posted", "match.challenge_accepted");
        assertThat(donnees(match, "match.challenge_accepted").get("opponentTeamId").asText()).isEqualTo(equipeB.toString());
    }

    @Test
    void defi_public_rend_le_match_visible_et_n_importe_quel_capitaine_l_accepte() throws Exception {
        UUID match = matchDans(Duration.ofDays(2));
        defier(organisateur, match, "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"PUBLIC\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.visibility").value("PUBLIC"));
        accepter(capitaineB, match, equipeB).andExpect(status().isOk());
    }

    @Test
    void seul_le_capitaine_de_l_equipe_lance_ou_accepte_un_defi() throws Exception {
        UUID match = matchDans(Duration.ofDays(2));
        // L'organisateur n'est pas capitaine de equipeB : 403, même s'il le prétend dans le corps.
        defier(organisateur, match, "{\"teamId\":\"" + equipeB + "\",\"visibility\":\"PUBLIC\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.type").value("https://teamslot.app/problems/not-team-captain"));
        defier(capitaineB, match, defiDirect()).andExpect(status().isForbidden());

        defier(organisateur, match, defiDirect()).andExpect(status().isOk());
        accepter(UUID.randomUUID(), match, equipeB).andExpect(status().isForbidden());
        assertThat(types(match)).containsExactly("match.challenge_posted");
    }

    @Test
    void defi_direct_reserve_a_l_equipe_designee() throws Exception {
        UUID match = matchDans(Duration.ofDays(2));
        UUID equipeC = UUID.randomUUID();
        UUID capitaineC = UUID.randomUUID();
        capitaines.definir(equipeC, capitaineC);
        defier(organisateur, match, defiDirect()).andExpect(status().isOk());
        accepter(capitaineC, match, equipeC).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/challenge-not-for-your-team"));
    }

    @Test
    void defi_incoherent_400_et_doublon_409() throws Exception {
        UUID match = matchDans(Duration.ofDays(2));
        defier(organisateur, match, "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"PRIVATE\"}").andExpect(status().isBadRequest());
        defier(organisateur, match, "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"PRIVATE\",\"opponentTeamId\":\"" + equipeA + "\"}")
                .andExpect(status().isBadRequest());
        defier(organisateur, match, "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"AUTRE\"}").andExpect(status().isBadRequest());
        defier(organisateur, match, defiDirect()).andExpect(status().isOk());
        defier(organisateur, match, defiDirect()).andExpect(status().isConflict());
        accepter(capitaineB, match, equipeB).andExpect(status().isOk());
        accepter(capitaineB, match, equipeB).andExpect(status().isConflict());
    }

    @Test
    void pas_de_defi_sur_un_match_commence_ni_par_un_autre_que_l_organisateur() throws Exception {
        defier(organisateur, matchDans(Duration.ofHours(-1)), defiDirect()).andExpect(status().isConflict());
        UUID autreOrganisateur = UUID.randomUUID();
        UUID match = donnees().creerMatch(autreOrganisateur, "CONFIRMED", Instant.now().plus(Duration.ofDays(1)), 0);
        defier(organisateur, match, defiDirect()).andExpect(status().isForbidden());
        defier(organisateur, UUID.randomUUID(), defiDirect()).andExpect(status().isNotFound());
    }

    // SCRUM-165 : score

    @Test
    void match_entre_amis_l_organisateur_saisit_et_le_score_est_confirme() throws Exception {
        UUID match = matchDans(Duration.ofHours(-2));
        UUID joueur = UUID.randomUUID();
        donnees().ajouterParticipant(match, joueur, null, "CONFIRMED", organisateur);

        score(joueur, match, 3, 2).andExpect(status().isForbidden());
        score(organisateur, match, 3, 2).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED")).andExpect(jsonPath("$.scoreA").value(3));
        score(organisateur, match, 4, 2).andExpect(status().isConflict());
        assertThat(types(match)).containsExactly("match.result_submitted", "match.result_confirmed");
        JsonNode confirme = donnees(match, "match.result_confirmed");
        assertThat(confirme.get("userIds")).hasSize(2); // organisateur et joueur
    }

    @Test
    void score_refuse_avant_le_debut_ou_hors_bornes() throws Exception {
        score(organisateur, matchDans(Duration.ofHours(3)), 1, 0).andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/match-not-started"));
        score(organisateur, matchDans(Duration.ofHours(-2)), -1, 0).andExpect(status().isBadRequest());
    }

    @Test
    void defi_les_deux_capitaines_confirment_ou_contestent() throws Exception {
        UUID match = matchDans(Duration.ofDays(1));
        UUID joueurA = UUID.randomUUID();
        UUID joueurB = UUID.randomUUID();
        capitaines.ajouterMembre(equipeA, joueurA);
        capitaines.ajouterMembre(equipeB, joueurB);
        capitaines.ajouterMembre(equipeB, capitaineB);
        donnees().ajouterParticipant(match, joueurA, null, "CONFIRMED", organisateur);
        donnees().ajouterParticipant(match, joueurB, null, "CONFIRMED", organisateur);
        donnees().ajouterParticipant(match, capitaineB, null, "CONFIRMED", organisateur);
        defier(organisateur, match, defiDirect()).andExpect(status().isOk());
        accepter(capitaineB, match, equipeB).andExpect(status().isOk());
        mongo.updateFirst(Query.query(org.springframework.data.mongodb.core.query.Criteria.where("_id").is(match.toString())),
                new org.springframework.data.mongodb.core.query.Update().set("startsAt",
                        java.util.Date.from(Instant.now().minus(Duration.ofHours(2)))), "matches");

        score(organisateur, match, 2, 1).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SUBMITTED"));
        score(capitaineB, match, 1, 1).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("DISPUTED"));
        score(UUID.randomUUID(), match, 2, 1).andExpect(status().isForbidden());
        // Le capitaine B corrige : les deux saisies concordent.
        score(capitaineB, match, 2, 1).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CONFIRMED"));
        assertThat(types(match)).contains("match.result_disputed", "match.result_confirmed");
        assertThat(donnees(match, "match.result_confirmed").get("kind").asText()).isEqualTo("TEAM_VS_TEAM");
        // SCRUM-169 : les deux équipes, pour leurs statistiques.
        assertThat(donnees(match, "match.result_confirmed").get("teamA").asText()).isEqualTo(equipeA.toString());
        assertThat(donnees(match, "match.result_confirmed").get("teamB").asText()).isEqualTo(equipeB.toString());
        // Victoires des joueurs : chaque côté réunit les membres de l'équipe, pas le tirage au sort.
        assertThat(donnees(match, "match.result_confirmed").get("sideA").toString())
                .contains(organisateur.toString(), joueurA.toString()).doesNotContain(joueurB.toString());
        assertThat(donnees(match, "match.result_confirmed").get("sideB").toString())
                .contains(capitaineB.toString(), joueurB.toString()).doesNotContain(joueurA.toString());
    }

    // SCRUM-165 : vote du MVP

    @Test
    void vote_une_voix_par_participant_jamais_pour_soi_et_invite_elu() throws Exception {
        UUID match = matchDans(Duration.ofHours(-2));
        UUID joueur = UUID.randomUUID();
        donnees().ajouterParticipant(match, joueur, null, "CONFIRMED", organisateur);
        donnees().ajouterParticipant(match, null, "Yassir", "CONFIRMED", organisateur);
        String yassir = participant(match, null, "Yassir");

        voter(UUID.randomUUID(), match, yassir).andExpect(status().isForbidden());
        voter(joueur, match, participant(match, joueur, null)).andExpect(status().isBadRequest());
        voter(joueur, match, UUID.randomUUID().toString()).andExpect(status().isBadRequest());
        voter(joueur, match, yassir).andExpect(status().isCreated());
        voter(joueur, match, yassir).andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/mvp-already-voted"));
        voter(organisateur, match, yassir).andExpect(status().isCreated());
    }

    @Test
    void vote_ferme_avant_le_debut_et_apres_24_h() throws Exception {
        UUID futur = matchDans(Duration.ofHours(2));
        UUID ancien = matchDans(Duration.ofHours(-30));
        for (UUID match : List.of(futur, ancien)) {
            UUID joueur = UUID.randomUUID();
            donnees().ajouterParticipant(match, joueur, null, "CONFIRMED", organisateur);
            donnees().ajouterParticipant(match, null, "Yassir", "CONFIRMED", organisateur);
            voter(joueur, match, participant(match, null, "Yassir")).andExpect(status().isConflict());
        }
    }

    @Test
    void cloture_publie_le_mvp_une_seule_fois() throws Exception {
        UUID match = matchDans(Duration.ofHours(-2));
        UUID joueur = UUID.randomUUID();
        donnees().ajouterParticipant(match, joueur, null, "CONFIRMED", organisateur);
        donnees().ajouterParticipant(match, null, "Yassir", "CONFIRMED", organisateur);
        voter(organisateur, match, participant(match, joueur, null)).andExpect(status().isCreated());
        voter(joueur, match, participant(match, null, "Yassir")).andExpect(status().isCreated());

        // Vote encore ouvert : rien n'est clos.
        assertThat(mvp.cloreLesVotes()).isZero();
        mongo.updateFirst(Query.query(org.springframework.data.mongodb.core.query.Criteria.where("_id").is(match.toString())),
                new org.springframework.data.mongodb.core.query.Update().set("startsAt",
                        java.util.Date.from(Instant.now().minus(Duration.ofHours(30)))), "matches");
        assertThat(mvp.cloreLesVotes()).isEqualTo(1);
        assertThat(mvp.cloreLesVotes()).isZero();

        JsonNode elu = donnees(match, "match.mvp_elected");
        assertThat(elu.get("participantIds")).hasSize(2); // ex æquo : une voix chacun
        assertThat(elu.get("userIds")).hasSize(1);        // l'invité n'a pas de compte
        assertThat(elu.toString()).doesNotContain("Yassir");
    }

    // SCRUM-166 : absents signalés par l'organisateur

    private ResultActions absents(UUID qui, UUID match, String... participants) throws Exception {
        String liste = String.join("\",\"", participants);
        return poster(qui, "/api/v1/matches/" + match + "/no-shows",
                "{\"participantIds\":[" + (participants.length == 0 ? "" : "\"" + liste + "\"") + "]}");
    }

    @Test
    void organisateur_signale_les_absents_une_fois_et_ils_ne_comptent_pas_comme_joueurs() throws Exception {
        UUID match = matchDans(Duration.ofHours(-2));
        UUID present = UUID.randomUUID();
        UUID absent = UUID.randomUUID();
        donnees().ajouterParticipant(match, present, null, "CONFIRMED", organisateur);
        donnees().ajouterParticipant(match, absent, null, "CONFIRMED", organisateur);
        donnees().ajouterParticipant(match, null, "Yassir", "CONFIRMED", organisateur);
        String idAbsent = participant(match, absent, null);
        String idInvite = participant(match, null, "Yassir");

        absents(present, match, idAbsent).andExpect(status().isForbidden());
        absents(organisateur, match).andExpect(status().isBadRequest());
        absents(organisateur, match, UUID.randomUUID().toString()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/invalid-no-show"));
        absents(organisateur, match, idAbsent, idInvite).andExpect(status().isNoContent());
        absents(organisateur, match, idAbsent).andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/no-show-already-reported"));

        JsonNode evenement = donnees(match, "match.no_show");
        assertThat(evenement.get("absentUserIds")).hasSize(1); // l'invité sans compte n'y figure pas
        assertThat(evenement.get("absentUserIds").get(0).asText()).isEqualTo(absent.toString());
        assertThat(evenement.toString()).doesNotContain("Yassir");

        score(organisateur, match, 2, 1).andExpect(status().isOk());
        JsonNode confirme = donnees(match, "match.result_confirmed");
        assertThat(confirme.get("userIds")).hasSize(2); // organisateur et joueur présent
        assertThat(confirme.get("userIds").toString()).doesNotContain(absent.toString());
    }

    @Test
    void absents_hors_fenetre_ou_apres_le_score_refuses() throws Exception {
        for (Duration ecart : List.of(Duration.ofHours(2), Duration.ofHours(-30))) {
            UUID match = matchDans(ecart);
            donnees().ajouterParticipant(match, UUID.randomUUID(), null, "CONFIRMED", organisateur);
            String id = donnees().match(match).getList("participants", Document.class).getFirst().getString("id");
            absents(organisateur, match, id).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.type").value("https://teamslot.app/problems/no-show-closed"));
        }
        UUID joue = matchDans(Duration.ofHours(-2));
        UUID joueur = UUID.randomUUID();
        donnees().ajouterParticipant(joue, joueur, null, "CONFIRMED", organisateur);
        score(organisateur, joue, 1, 1).andExpect(status().isOk());
        absents(organisateur, joue, participant(joue, joueur, null)).andExpect(status().isConflict());
        absents(organisateur, UUID.randomUUID(), UUID.randomUUID().toString()).andExpect(status().isNotFound());
    }

    // Lecture de l'après-match pour les écrans (getCompetition)

    private ResultActions etat(UUID qui, UUID match) throws Exception {
        return mvc.perform(get("/api/v1/matches/" + match + "/competition").with(appelant(qui)));
    }

    @Test
    void etat_de_l_apres_match_pour_les_participants_seulement_sans_reveler_les_votes() throws Exception {
        UUID match = matchDans(Duration.ofHours(-2));
        UUID joueur = UUID.randomUUID();
        donnees().ajouterParticipant(match, joueur, null, "CONFIRMED", organisateur);
        donnees().ajouterParticipant(match, null, "Yassir", "CONFIRMED", organisateur);
        String yassir = participant(match, null, "Yassir");

        etat(UUID.randomUUID(), match).andExpect(status().isForbidden());
        etat(organisateur, UUID.randomUUID()).andExpect(status().isNotFound());
        etat(organisateur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.result").doesNotExist())
                .andExpect(jsonPath("$.canSubmitResult").value(true))
                .andExpect(jsonPath("$.canReportNoShows").value(true))
                .andExpect(jsonPath("$.voteOpen").value(true))
                .andExpect(jsonPath("$.canVote").value(true));
        etat(joueur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.canSubmitResult").value(false))
                .andExpect(jsonPath("$.canReportNoShows").value(false));

        voter(joueur, match, yassir).andExpect(status().isCreated());
        score(organisateur, match, 3, 2).andExpect(status().isOk());
        etat(joueur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.result.scoreA").value(3))
                .andExpect(jsonPath("$.result.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.myVoteParticipantId").value(yassir))
                .andExpect(jsonPath("$.canVote").value(false))
                .andExpect(jsonPath("$.mvpParticipantIds").isEmpty());
        // L'organisateur ne voit pas la voix du joueur, et ne peut plus signaler d'absents après le score.
        etat(organisateur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.myVoteParticipantId").doesNotExist())
                .andExpect(jsonPath("$.canSubmitResult").value(false))
                .andExpect(jsonPath("$.canReportNoShows").value(false));

        mongo.updateFirst(Query.query(org.springframework.data.mongodb.core.query.Criteria.where("_id").is(match.toString())),
                new org.springframework.data.mongodb.core.query.Update().set("startsAt",
                        java.util.Date.from(Instant.now().minus(Duration.ofHours(30)))), "matches");
        assertThat(mvp.cloreLesVotes()).isEqualTo(1);
        etat(organisateur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.voteClosed").value(true))
                .andExpect(jsonPath("$.voteOpen").value(false))
                .andExpect(jsonPath("$.mvpParticipantIds[0]").value(yassir));
    }

    @Test
    void etat_avant_le_match_rien_n_est_ouvert() throws Exception {
        UUID match = matchDans(Duration.ofHours(2));
        etat(organisateur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.canSubmitResult").value(false))
                .andExpect(jsonPath("$.voteOpen").value(false))
                .andExpect(jsonPath("$.canVote").value(false))
                .andExpect(jsonPath("$.canReportNoShows").value(false))
                .andExpect(jsonPath("$.voteOpensAt").exists());
    }

    // SCRUM-168 : écrans des défis

    @Test
    void etat_donne_le_defi_et_si_l_organisateur_capitaine_peut_defier() throws Exception {
        UUID match = matchDans(Duration.ofHours(2));
        etat(organisateur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.canChallenge").value(true))
                .andExpect(jsonPath("$.challenge").doesNotExist());

        defier(organisateur, match, "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"PUBLIC\"}")
                .andExpect(status().isOk());

        etat(organisateur, match).andExpect(status().isOk())
                .andExpect(jsonPath("$.canChallenge").value(false))
                .andExpect(jsonPath("$.challenge.teamId").value(equipeA.toString()))
                .andExpect(jsonPath("$.challenge.visibility").value("PUBLIC"))
                .andExpect(jsonPath("$.challenge.status").value("POSTED"));
    }

    @Test
    void defis_a_relever_publics_et_directs_pour_mes_equipes_jamais_les_miens() throws Exception {
        UUID publicA = matchDans(Duration.ofHours(3));
        UUID directB = matchDans(Duration.ofHours(2));
        UUID equipeC = UUID.randomUUID();
        UUID directC = matchDans(Duration.ofHours(4));
        defier(organisateur, publicA, "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"PUBLIC\"}")
                .andExpect(status().isOk());
        defier(organisateur, directB, defiDirect()).andExpect(status().isOk());
        defier(organisateur, directC, "{\"teamId\":\"" + equipeA + "\",\"visibility\":\"PRIVATE\",\"opponentTeamId\":\""
                + equipeC + "\"}").andExpect(status().isOk());

        // Capitaine B : le défi public et le défi direct adressé à B, par date ; pas celui adressé à C.
        mvc.perform(get("/api/v1/matches/challenges").with(appelant(capitaineB))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].matchId").value(directB.toString()))
                .andExpect(jsonPath("$[0].opponentTeamId").value(equipeB.toString()))
                .andExpect(jsonPath("$[1].matchId").value(publicA.toString()))
                .andExpect(jsonPath("$[1].visibility").value("PUBLIC"));
        // L'organisateur ne voit pas ses propres défis ; un joueur sans équipe ne voit rien.
        mvc.perform(get("/api/v1/matches/challenges").with(appelant(organisateur)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/v1/matches/challenges").with(appelant(UUID.randomUUID())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));

        // Un défi accepté n'est plus à relever.
        accepter(capitaineB, directB, equipeB).andExpect(status().isOk());
        mvc.perform(get("/api/v1/matches/challenges").with(appelant(capitaineB)))
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void membres_des_equipes_suivent_les_evenements_team() {
        UUID equipe = UUID.randomUUID();
        UUID capitaine = UUID.randomUUID();
        UUID joueur = UUID.randomUUID();
        assertThat(capitaines.membres(equipe)).isEmpty();

        projection.surCapitaine(equipe, capitaine);
        projection.surMembreArrive(equipe, joueur);
        projection.surMembreArrive(equipe, joueur);
        assertThat(capitaines.membres(equipe)).containsExactlyInAnyOrder(capitaine, joueur);

        projection.surMembreParti(equipe, joueur);
        assertThat(capitaines.membres(equipe)).containsExactly(capitaine);
        assertThat(capitaines.capitaine(equipe)).contains(capitaine);
    }
}
