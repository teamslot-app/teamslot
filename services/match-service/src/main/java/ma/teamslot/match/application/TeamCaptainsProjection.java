package ma.teamslot.match.application;

import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * SCRUM-164 : tient à jour le capitaine de chaque équipe à partir de team.created et team.captain_changed ; et ses
 * membres (team.member_joined, team.member_left), pour compter les victoires des joueurs d'un défi.
 */
@Service
public class TeamCaptainsProjection {

    private final TeamCaptains capitaines;

    public TeamCaptainsProjection(TeamCaptains capitaines) {
        this.capitaines = capitaines;
    }

    public void surCapitaine(UUID equipe, UUID capitaine) {
        capitaines.definir(equipe, capitaine);
        capitaines.ajouterMembre(equipe, capitaine);
    }

    /** Victoires des joueurs dans un défi : membres de chaque équipe (team.member_joined, team.member_left). */
    public void surMembreArrive(UUID equipe, UUID joueur) {
        capitaines.ajouterMembre(equipe, joueur);
    }

    public void surMembreParti(UUID equipe, UUID joueur) {
        capitaines.retirerMembre(equipe, joueur);
    }
}
