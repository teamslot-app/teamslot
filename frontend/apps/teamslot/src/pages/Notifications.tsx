import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@teamslot/ui/api'
import { formatHeure, formatJour } from '../format'
import { lireNotifications, TEXTES, type Notification } from '../matchs/notifications'
import Alerte from '@teamslot/ui/ui/Alerte'
import EnTetePage, { Chiffre } from '@teamslot/ui/ui/EnTetePage'

/**
 * SCRUM-81, côté plateforme joueur (SCRUM-154) : « Mes notifications », en fil daté (non lues marquées d'un carré
 * citron et annoncées « Non lue » aux lecteurs d'écran). Ouvrir une notification la marque comme lue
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

  const nonLues = liste?.filter((n) => !n.readAt).length ?? 0

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Ton fil"
        titre="Mes notifications"
        accroche="Ce qui s’est passé sur tes matchs. Ouvre une notification pour aller au match."
        chiffres={
          liste &&
          liste.length > 0 && <Chiffre valeur={String(nonLues)} legende={nonLues > 1 ? 'non lues' : 'non lue'} />
        }
      />
      <div className="mt-8" aria-live="polite">
        {liste === undefined && <p className="text-sauge">Chargement…</p>}
        {liste === null && <Alerte>Impossible de charger tes notifications. Réessaie dans un instant.</Alerte>}
        {liste?.length === 0 && (
          <p className="font-titre text-2xl font-extrabold text-papier">Aucune notification pour l’instant.</p>
        )}
      </div>
      {liste && liste.length > 0 && (
        <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
          {liste.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => ouvrir(n)}
                className="group relative grid w-full grid-cols-[1rem_1fr] items-center gap-x-5 gap-y-1 py-5 text-left transition-colors duration-200 hover:bg-nuit-claire sm:grid-cols-[1rem_1fr_auto] sm:px-4"
              >
                <span
                  aria-hidden="true"
                  className={`size-3 ${n.readAt ? 'border border-sauge/40' : 'bg-citron'}`}
                />
                <span className={`text-lg group-hover:text-citron ${n.readAt ? 'text-sauge' : 'font-bold text-papier'}`}>
                  {!n.readAt && <span className="sr-only">Non lue :{' '}</span>}
                  {TEXTES[n.type]}
                </span>
                <span className="col-start-2 text-sm text-sauge sm:col-start-3 sm:text-right">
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
