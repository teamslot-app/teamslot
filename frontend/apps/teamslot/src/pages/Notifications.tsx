import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { formatHeure, formatJour } from '../format'
import { lireNotifications, TEXTES, type Notification } from '../matchs/notifications'
import Alerte from '../ui/Alerte'

/**
 * SCRUM-81, côté plateforme joueur (SCRUM-154) : « Mes notifications ». Ouvrir une notification la marque comme lue
 * (POST …/read, idempotent) puis mène au match. Le serveur ne renvoie que mes notifications (sub du JWT).
 */
export default function Notifications() {
  const [liste, setListe] = useState<Notification[] | null | undefined>(undefined)
  const naviguer = useNavigate()

  useEffect(() => {
    let annule = false
    lireNotifications().then((l) => {
      if (!annule) setListe(l)
    })
    return () => {
      annule = true
    }
  }, [])

  async function ouvrir(n: Notification) {
    if (!n.readAt) {
      // Même si le marquage échoue, on ouvre le match : la notification restera simplement « non lue ».
      await api.notification
        .POST('/api/v1/notifications/{notificationId}/read', { params: { path: { notificationId: n.id } } })
        .catch(() => undefined)
    }
    naviguer(`/matchs/${n.matchId}`)
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-extrabold tracking-tight text-papier">Mes notifications</h1>
      <div className="mt-8" aria-live="polite">
        {liste === undefined && <p className="text-sauge">Chargement…</p>}
        {liste === null && <Alerte>Impossible de charger tes notifications. Réessaie dans un instant.</Alerte>}
        {liste?.length === 0 && <p className="text-sauge">Aucune notification pour l’instant.</p>}
      </div>
      {liste && liste.length > 0 && (
        <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
          {liste.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => ouvrir(n)}
                className="group flex min-h-16 w-full flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4 text-left"
              >
                <span className={`text-lg group-hover:text-citron ${n.readAt ? 'text-sauge' : 'font-bold text-papier'}`}>
                  {!n.readAt && <span className="sr-only">Non lue :{' '}</span>}
                  {TEXTES[n.type]}
                </span>
                <span className="text-sm text-sauge">
                  {formatJour(n.createdAt)} à {formatHeure(n.createdAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
