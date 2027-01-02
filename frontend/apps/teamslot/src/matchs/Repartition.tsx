import { useState, type ReactNode } from 'react'
import type { MatchComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'
import Alerte from '@teamslot/ui/ui/Alerte'
import Info from '@teamslot/ui/ui/Info'
import { INDISPONIBLE, messageServeur } from './commun'

type Participant = MatchComponents['schemas']['Participant']
type Envoi = { type: 'repos' } | { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

type Props = {
  matchId: string
  participants: Participant[]
  /** Relit les participants : le serveur a enregistré le côté de chacun. */
  surReparti: () => void
  section: (titre: string, contenu: ReactNode) => ReactNode
}

/**
 * SCRUM-61 : l'organisateur tire au sort les deux équipes (côtés A et B). Affiché seulement pour un match confirmé
 * et pas encore commencé ; le serveur revérifie tout (403 pas organisateur, 409 pas confirmé ou moins de 2 joueurs)
 * et inscrit l'organisateur s'il ne l'est pas. Un nouveau tirage remplace le précédent.
 */
export default function Repartition({ matchId, participants, surReparti, section }: Props) {
  const [envoi, setEnvoi] = useState<Envoi>({ type: 'repos' })
  const dejaFait = participants.some((p) => p.side)

  async function tirer() {
    if (envoi.type === 'envoi') return
    setEnvoi({ type: 'envoi' })
    try {
      const { error, response } = await api.match.POST('/api/v1/matches/{id}/split', {
        params: { path: { id: matchId }, query: { strategy: 'random' } },
      })
      if (response.ok) {
        setEnvoi({ type: 'ok' })
        surReparti()
      } else setEnvoi({ type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      setEnvoi({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  return section(
    'Les deux équipes',
    <>
      <p className="text-sm text-sauge">
        {dejaFait
          ? 'Le côté de chaque joueur est affiché dans la liste. Un nouveau tirage remplace celui-ci.'
          : 'Tire au sort les deux équipes, côté A et côté B. Tu joues aussi : tu es ajouté si besoin.'}
      </p>
      <button
        type="button"
        onClick={tirer}
        disabled={envoi.type === 'envoi'}
        className={`${dejaFait ? 'bouton-contour' : 'bouton-principal'} self-start disabled:opacity-50`}
      >
        {envoi.type === 'envoi' ? 'Tirage…' : dejaFait ? 'Refaire le tirage' : 'Répartir les équipes'}
      </button>
      {envoi.type === 'ok' && <Info>Équipes tirées au sort.</Info>}
      {envoi.type === 'erreur' && <Alerte>{envoi.message}</Alerte>}
    </>,
  )
}
