package ma.teamslot.identity.application;

import java.util.UUID;

/** Essais du mot de passe actuel, par compte : un jeton volé ne permet pas de deviner le mot de passe. */
public interface LimiteMotDePasse {

    /** 0 si un essai est permis (il est alors compté) ; sinon, les secondes à attendre. */
    long attendreAvantEssai(UUID compte);

    /** Le mot de passe était bon : le compteur repart de zéro. */
    void effacer(UUID compte);
}
