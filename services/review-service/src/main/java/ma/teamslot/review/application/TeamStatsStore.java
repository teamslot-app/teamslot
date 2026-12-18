package ma.teamslot.review.application;

import java.util.UUID;

/** Port de sortie de SCRUM-169 : compteurs par équipe. */
public interface TeamStatsStore {

    /** Ajoute un match joué à l'équipe, avec ses buts marqués et encaissés (victoire, nul ou défaite). */
    void ajouterMatch(UUID equipe, int marques, int encaisses);

    /** Équipe inconnue : compteurs à zéro. */
    StatistiquesEquipe lire(UUID equipe);
}
