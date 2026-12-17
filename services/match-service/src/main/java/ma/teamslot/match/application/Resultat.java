package ma.teamslot.match.application;

import java.util.Map;
import java.util.UUID;

/**
 * SCRUM-165 : score d'un match. saisies : score saisi par côté ("A", "B") pour un défi entre équipes, ou par
 * l'organisateur (côté "ORGANISATEUR") pour un match entre amis.
 */
public record Resultat(String statut, Integer scoreA, Integer scoreB, Map<String, Saisie> saisies) {

    public static final String SAISI = "SUBMITTED";
    public static final String CONFIRME = "CONFIRMED";
    public static final String CONTESTE = "DISPUTED";

    public record Saisie(int scoreA, int scoreB, UUID par) {
        boolean memeScore(Saisie autre) {
            return scoreA == autre.scoreA && scoreB == autre.scoreB;
        }
    }

    public boolean confirme() {
        return CONFIRME.equals(statut);
    }
}
