// Adapté de frontend/apps/teamslot/src/auth/actions.ts (gel du web) : mêmes messages et mêmes règles.
// À déplacer dans @teamslot/shared après la soutenance, pour que web et mobile partagent le même code.
import type { Api } from '@teamslot/shared'

import { api as apiParDefaut } from '../api'
import { session } from './session'

/** Erreur affichable telle quelle à l'utilisateur. */
export class ErreurAuth extends Error {}

/** SCRUM-135 : mot de passe correct, mais e-mail pas encore vérifié (403) : on propose de saisir le code. */
export class ErreurEmailNonVerifie extends ErreurAuth {}

const MESSAGE_CONNEXION = 'Téléphone ou mot de passe incorrect'
const MESSAGE_INDISPONIBLE = 'Service momentanément indisponible. Réessaie dans un instant.'

/** Dernier segment du « type » d'un Problem Details (RFC 9457), par exemple « email-not-verified ». */
function typeDuProbleme(erreur: unknown): string {
  return ((erreur ?? {}) as { type?: string }).type?.split('/').pop() ?? ''
}

export async function seConnecter(phone: string, password: string, api: Api = apiParDefaut()) {
  const resultat = await api.identity
    .POST('/api/v1/auth/login', { body: { phone, password } })
    .catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  if (resultat.data) {
    await session.ouvrir(resultat.data)
    return
  }
  if (resultat.response.status === 403 && typeDuProbleme(resultat.error) === 'email-not-verified') {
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

/** Erreur d'inscription avec l'étape du formulaire où se trouve le champ à corriger (1 : toi, 2 : contact, 3 : mot de passe). */
export class ErreurInscription extends ErreurAuth {
  readonly etape: 1 | 2 | 3 | null

  constructor(message: string, etape: 1 | 2 | 3 | null) {
    super(message)
    this.etape = etape
  }
}

const ETAPES_INSCRIPTION: Record<string, 1 | 2 | 3> = {
  'account-exists': 2,
  'invalid-phone': 2,
  'invalid-birth-date': 1,
  'weak-password': 3,
}

const MESSAGES_INSCRIPTION: Record<string, string> = {
  'account-exists':
    'Un compte existe déjà avec ce numéro ou cette adresse e-mail. Essaie de te connecter.',
  'invalid-phone': 'Ce numéro ne correspond pas au pays choisi.',
  'invalid-birth-date': 'Vérifie ta date de naissance.',
}

export async function sInscrire(demande: DemandeInscription, api: Api = apiParDefaut()) {
  const resultat = await api.identity
    .POST('/api/v1/auth/register', { body: demande })
    .catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  const { status, ok } = resultat.response
  if (status === 400 || status === 409) {
    const probleme = (resultat.error ?? {}) as { violations?: unknown }
    const type = typeDuProbleme(resultat.error) || (status === 409 ? 'account-exists' : '')
    if (type === 'weak-password' && Array.isArray(probleme.violations)) {
      throw new ErreurInscription(`Mot de passe refusé : ${probleme.violations.join(', ')}.`, 3)
    }
    throw new ErreurInscription(
      MESSAGES_INSCRIPTION[type] ??
        (status === 409
          ? MESSAGES_INSCRIPTION['account-exists']
          : 'Vérifie les champs du formulaire.'),
      ETAPES_INSCRIPTION[type] ?? (status === 409 ? 2 : null),
    )
  }
  if (!ok) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  // SCRUM-133/135 : pas de connexion tout de suite : l'e-mail doit d'abord être vérifié avec le code reçu.
}

const MESSAGES_VERIFICATION: Record<string, string> = {
  'invalid-code': 'Ce code n’est pas le bon. Vérifie-le, ou demande un nouveau code.',
  'code-expired': 'Ce code a expiré. Demande un nouveau code.',
  'too-many-attempts': 'Trop d’essais pour ce code. Demande un nouveau code.',
}

/** SCRUM-135 — vérifie l'e-mail avec le code à 6 chiffres reçu (204 si c'est bon). */
export async function verifierEmail(email: string, code: string, api: Api = apiParDefaut()) {
  const resultat = await api.identity
    .POST('/api/v1/auth/email/verify', { body: { email, code } })
    .catch(() => null)
  if (!resultat) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
  if (resultat.response.ok) return
  throw new ErreurAuth(
    MESSAGES_VERIFICATION[typeDuProbleme(resultat.error)] ??
      (resultat.response.status >= 500
        ? MESSAGE_INDISPONIBLE
        : MESSAGES_VERIFICATION['invalid-code']),
  )
}

/** Demande un nouveau code. Le serveur répond toujours 202 : on ne dit pas si un e-mail est vraiment parti. */
export async function renvoyerCode(email: string, api: Api = apiParDefaut()) {
  const resultat = await api.identity
    .POST('/api/v1/auth/email/resend', { body: { email } })
    .catch(() => null)
  if (!resultat || resultat.response.status >= 500) throw new ErreurAuth(MESSAGE_INDISPONIBLE)
}
