import { api } from '../api'
import { session } from './session'

/** Erreur affichable telle quelle à l'utilisateur. */
export class ErreurAuth extends Error {}

/** SCRUM-135 : mot de passe correct, mais e-mail pas encore vérifié (403) : on propose de saisir le code. */
export class ErreurEmailNonVerifie extends ErreurAuth {}

const MESSAGE_CONNEXION = 'Téléphone ou mot de passe incorrect'
const MESSAGE_INDISPONIBLE = 'Service momentanément indisponible. Réessaie dans un instant.'

export async function seConnecter(phone: string, password: string): Promise<void> {
  const resultat = await api.identity.POST('/api/v1/auth/login', { body: { phone, password } }).catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  if (resultat.data) {
    session.ouvrir(resultat.data)
    return
  }
  const type = ((resultat.error ?? {}) as { type?: string }).type?.split('/').pop()
  if (resultat.response.status === 403 && type === 'email-not-verified') {
    throw new ErreurEmailNonVerifie("Ton e-mail n'est pas encore vérifié.")
  }
  // Un seul message pour 400, 401 et 404 : il ne dit pas si le compte existe.
  throw new ErreurAuth(resultat.response.status >= 500 ? MESSAGE_INDISPONIBLE : MESSAGE_CONNEXION)
}

/** SCRUM-135 — inscription v2 : e-mail, pays du numéro et date de naissance (contrat identity 2.0.0). */
export type DemandeInscription = {
  displayName: string
  email: string
  phone: string
  phoneCountry: string
  birthDate: string
  password: string
}

/**
 * Erreur d'inscription renvoyée par le serveur, avec l'étape du formulaire où se trouve le champ à corriger
 * (1 : toi, 2 : contact, 3 : mot de passe), pour y ramener la personne. null : pas d'étape précise.
 */
export class ErreurInscription extends ErreurAuth {
  readonly etape: 1 | 2 | 3 | null

  constructor(message: string, etape: 1 | 2 | 3 | null) {
    super(message)
    this.etape = etape
  }
}

/** Étape du formulaire concernée par chaque erreur du serveur. */
const ETAPES_INSCRIPTION: Record<string, 1 | 2 | 3> = {
  'account-exists': 2,
  'display-name-taken': 1,
  'invalid-phone': 2,
  'invalid-birth-date': 1,
  'weak-password': 3,
}

/** Message affiché pour chaque erreur du serveur (type du ProblemDetail). */
const MESSAGES_INSCRIPTION: Record<string, string> = {
  'account-exists': 'Un compte existe déjà avec ce numéro ou cette adresse e-mail. Essaie de te connecter.',
  'display-name-taken': 'Ce surnom est déjà pris. Choisis-en un autre.',
  'invalid-phone': 'Ce numéro ne correspond pas au pays choisi.',
  'invalid-birth-date': 'Vérifie ta date de naissance.',
}

export async function sInscrire(demande: DemandeInscription): Promise<void> {
  const resultat = await api.identity.POST('/api/v1/auth/register', { body: demande }).catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  const { status, ok } = resultat.response
  if (status === 400 || status === 409) {
    const probleme = (resultat.error ?? {}) as {
      type?: string
      violations?: unknown
    }
    const type = (probleme.type?.split('/').pop() ?? '') || (status === 409 ? 'account-exists' : '')
    if (type === 'weak-password' && Array.isArray(probleme.violations)) {
      throw new ErreurInscription(`Mot de passe refusé : ${probleme.violations.join(', ')}.`, 3)
    }
    throw new ErreurInscription(
      MESSAGES_INSCRIPTION[type] ??
        (status === 409 ? MESSAGES_INSCRIPTION['account-exists'] : 'Vérifie les champs du formulaire.'),
      ETAPES_INSCRIPTION[type] ?? (status === 409 ? 2 : null),
    )
  }
  if (!ok) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  // SCRUM-133/135 : pas de connexion tout de suite : l'e-mail doit d'abord être vérifié avec le code reçu.
}

/** Messages de la vérification du code (types des ProblemDetails du contrat identity 2.1.0). */
const MESSAGES_VERIFICATION: Record<string, string> = {
  'invalid-code': 'Ce code n’est pas le bon. Vérifie-le, ou demande un nouveau code.',
  'code-expired': 'Ce code a expiré. Demande un nouveau code.',
  'too-many-attempts': 'Trop d’essais pour ce code. Demande un nouveau code.',
}

/** SCRUM-135 — vérifie l'e-mail avec le code à 6 chiffres reçu (204 si c'est bon). */
export async function verifierEmail(email: string, code: string): Promise<void> {
  const resultat = await api.identity.POST('/api/v1/auth/email/verify', { body: { email, code } }).catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  if (resultat.response.ok) return
  const type = ((resultat.error ?? {}) as { type?: string }).type?.split('/').pop() ?? ''
  throw new ErreurAuth(
    MESSAGES_VERIFICATION[type] ??
      (resultat.response.status >= 500 ? MESSAGE_INDISPONIBLE : MESSAGES_VERIFICATION['invalid-code']),
  )
}

/** SCRUM-135 — demande un nouveau code. Le serveur répond toujours 202 : on ne sait pas (et on ne dit pas) si
 * un e-mail est vraiment parti. */
export async function renvoyerCode(email: string): Promise<void> {
  const resultat = await api.identity.POST('/api/v1/auth/email/resend', { body: { email } }).catch(() => null)
  if (!resultat || resultat.response.status >= 500) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
}

/** « Mot de passe refusé : au moins 12 caractères. » à partir de la liste du serveur, sinon null. */
function refusMotDePasse(erreur: unknown): string | null {
  const { violations } = (erreur ?? {}) as { violations?: unknown }
  return Array.isArray(violations) ? `Mot de passe refusé : ${violations.join(', ')}.` : null
}

/** Mot de passe oublié : demande un code par e-mail. Toujours 202 : on ne sait pas si un compte a cet e-mail. */
export async function demanderCodeMotDePasse(email: string): Promise<void> {
  const resultat = await api.identity.POST('/api/v1/auth/password/forgot', { body: { email } }).catch(() => null)
  if (!resultat || resultat.response.status >= 500) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  if (!resultat.response.ok) throw new ErreurAuth('Vérifie ton adresse e-mail.')
}

/** Mot de passe oublié : choisit le nouveau mot de passe avec le code reçu (204 si c'est bon). */
export async function reinitialiserMotDePasse(email: string, code: string, newPassword: string): Promise<void> {
  const resultat = await api.identity
    .POST('/api/v1/auth/password/reset', { body: { email, code, newPassword } })
    .catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  if (resultat.response.ok) return
  const type = ((resultat.error ?? {}) as { type?: string }).type?.split('/').pop() ?? ''
  throw new ErreurAuth(
    refusMotDePasse(resultat.error) ??
      MESSAGES_VERIFICATION[type] ??
      (resultat.response.status >= 500 ? MESSAGE_INDISPONIBLE : MESSAGES_VERIFICATION['invalid-code']),
  )
}

/**
 * Change le mot de passe du compte connecté. Le serveur ferme toutes les sessions et en ouvre une nouvelle pour cet
 * appareil : on remplace donc les jetons en mémoire.
 */
export async function changerMotDePasse(currentPassword: string, newPassword: string): Promise<void> {
  const resultat = await api.identity
    .PUT('/api/v1/users/me/password', { body: { currentPassword, newPassword } })
    .catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  if (resultat.data) {
    session.ouvrir(resultat.data)
    return
  }
  const { status } = resultat.response
  const type = ((resultat.error ?? {}) as { type?: string }).type?.split('/').pop()
  throw new ErreurAuth(
    refusMotDePasse(resultat.error) ??
      (type === 'wrong-password'
        ? 'Le mot de passe actuel n’est pas le bon.'
        : status === 429
          ? 'Trop d’essais. Réessaie dans quelques minutes.'
          : MESSAGE_INDISPONIBLE),
  )
}
