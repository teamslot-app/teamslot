/**
 * Informations passées d'un écran à l'autre pendant l'inscription (e-mail à vérifier, message de réussite).
 * Gardées EN MÉMOIRE, jamais dans les paramètres de navigation : l'e-mail ne doit pas finir dans une adresse
 * de page ou un journal (même règle que le web, qui utilise l'état de navigation).
 */
type Passage = { email?: string; depuisConnexion?: boolean; info?: string }

let passage: Passage = {}

export function deposer(valeurs: Passage) {
  passage = { ...valeurs }
}

export function lire(): Passage {
  return passage
}

export function vider() {
  passage = {}
}
