package ma.teamslot.match.adapter.in.kafka;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.UUID;
import ma.teamslot.events.EventReader;
import ma.teamslot.events.IdempotentProcessor;
import ma.teamslot.match.application.TeamCaptainsProjection;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** Membres des équipes (team.member_joined, team.member_left), pour les victoires des joueurs d'un défi. */
class TeamEventsListenerTests {

    private final TeamCaptainsProjection projection = mock(TeamCaptainsProjection.class);
    private final IdempotentProcessor processeur = mock(IdempotentProcessor.class);
    private TeamEventsListener ecouteur;
    private final UUID equipe = UUID.randomUUID();
    private final UUID joueur = UUID.randomUUID();

    @BeforeEach
    void preparer() {
        when(processeur.traiterUneFois(any(), any())).thenAnswer(i -> {
            i.<Runnable>getArgument(1).run();
            return true;
        });
        ecouteur = new TeamEventsListener(new EventReader(JsonMapper.builder().build()), processeur, projection);
    }

    private String evenement(String type, String producteur, String donnees) {
        return """
                {"eventId":"%s","type":"%s","version":1,"occurredAt":"2026-12-18T12:00:00Z",
                 "producer":"%s","data":%s}
                """.formatted(UUID.randomUUID(), type, producteur, donnees);
    }

    @Test
    void membre_arrive_puis_parti() {
        String donnees = "{\"teamId\":\"%s\",\"userId\":\"%s\",\"role\":\"MEMBER\"}".formatted(equipe, joueur);
        ecouteur.recevoir(evenement("team.member_joined", "team-service", donnees));
        verify(projection).surMembreArrive(equipe, joueur);
        ecouteur.recevoir(evenement("team.member_left", "team-service", donnees));
        verify(projection).surMembreParti(equipe, joueur);
        verify(projection, never()).surCapitaine(any(), any());
    }

    @Test
    void capitaine_a_la_creation() {
        ecouteur.recevoir(evenement("team.created", "team-service",
                "{\"teamId\":\"%s\",\"name\":\"Lions\",\"captainId\":\"%s\"}".formatted(equipe, joueur)));
        verify(projection).surCapitaine(equipe, joueur);
    }

    @Test
    void producteur_inconnu_ignore() {
        ecouteur.recevoir(evenement("team.member_joined", "autre-service",
                "{\"teamId\":\"%s\",\"userId\":\"%s\"}".formatted(equipe, joueur)));
        verifyNoInteractions(projection);
    }

    @Test
    void changement_de_capitaine() {
        ecouteur.recevoir(evenement("team.captain_changed", "team-service",
                "{\"teamId\":\"%s\",\"newCaptainId\":\"%s\"}".formatted(equipe, joueur)));
        verify(projection).surCapitaine(equipe, joueur);
    }
}
