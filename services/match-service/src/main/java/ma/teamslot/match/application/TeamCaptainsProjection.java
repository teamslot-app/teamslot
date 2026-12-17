package ma.teamslot.match.application;

import java.util.UUID;
import org.springframework.stereotype.Service;

/** SCRUM-164 : tient à jour le capitaine de chaque équipe à partir de team.created et team.captain_changed. */
@Service
public class TeamCaptainsProjection {

    private final TeamCaptains capitaines;

    public TeamCaptainsProjection(TeamCaptains capitaines) {
        this.capitaines = capitaines;
    }

    public void surCapitaine(UUID equipe, UUID capitaine) {
        capitaines.definir(equipe, capitaine);
    }
}
