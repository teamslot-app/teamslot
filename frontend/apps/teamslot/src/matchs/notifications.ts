import type { NotificationComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'

export type Notification = NotificationComponents['schemas']['Notification']

/** Texte de chaque type connu. Le contrat prévient : d'autres types viendront, le front ignore ceux qu'il ne connaît pas. */
export const TEXTES: Partial<Record<string, string>> = {
  MATCH_PARTICIPANT_ADDED: 'On t’a ajouté à un match.',
  MATCH_JOIN_ACCEPTED: 'Ta demande pour rejoindre un match est acceptée.',
  MATCH_CONFIRMED: 'Un de tes matchs est confirmé.',
}

const connue = (n: Notification) => TEXTES[n.type] !== undefined

/** Mes notifications (GET /api/v1/notifications), les 50 plus récentes. null en cas d'erreur. */
export async function lireNotifications(): Promise<Notification[] | null> {
  try {
    const { data } = await api.notification.GET('/api/v1/notifications', { params: { query: { limit: 50 } } })
    return data ? data.items.filter(connue) : null
  } catch {
    return null
  }
}
