package ma.teamslot.review.application;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Port de sortie : compteurs par joueur et matchs déjà comptés. */
public interface PlayerStatsStore {

    /** Note que ce fait (match + nature) a été compté ; false s'il l'était déjà (aucun double comptage). */
    boolean marquerCompte(UUID matchId, String nature);

    void ajouterMatchJoue(Collection<UUID> joueurs);

    /** Joueurs du côté qui a marqué le plus de buts (match nul : aucun). */
    void ajouterVictoire(Collection<UUID> joueurs);

    void ajouterMvp(Collection<UUID> joueurs);

    void ajouterAbsence(Collection<UUID> joueurs, Instant le);

    /** Une ligne par identifiant demandé, dans le même ordre (joueur inconnu : compteurs à zéro). */
    List<StatistiquesJoueur> lire(List<UUID> joueurs);
}
