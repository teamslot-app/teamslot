import type { MatchComponents } from '@teamslot/shared'
import { useState, type ReactNode } from 'react'

import { api } from '../api'
import { Alerte } from '../ui/Alerte'
import { Bouton } from '../ui/Bouton'
import { Info } from '../ui/Info'
import { Texte } from '../ui/Texte'
import { INDISPONIBLE, messageServeur } from './commun'

type Participant = MatchComponents['schemas']['Participant']
type Envoi =
  { type: 'repos' } | { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

type Props = {
  matchId: string
  participants: Participant[]
  /** Relit les participants : le serveur a enregistré le côté de chacun. */
  surReparti: () => void
  rubrique: (titre: string, contenu: ReactNode) => ReactNode
}

/**
 * Tirage des deux équipes par l'organisateur (SCRUM-61), comme le web (matchs/Repartition.tsx) : match confirmé et
 * pas encore commencé seulement. Le serveur revérifie tout ; un nouveau tirage remplace le précédent.
 */
export function Repartition({ matchId, participants, surReparti, rubrique }: Props) {
  const [envoi, setEnvoi] = useState<Envoi>({ type: 'repos' })
  const dejaFait = participants.some((p) => p.side)

  async function tirer() {
    if (envoi.type === 'envoi') return
    setEnvoi({ type: 'envoi' })
    try {
      const { error, response } = await api().match.POST('/api/v1/matches/{id}/split', {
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

  return rubrique(
    'Les deux équipes',
    <>
      <Texte>
        {dejaFait
          ? 'Le côté de chaque joueur est affiché dans la liste. Un nouveau tirage remplace celui-ci.'
          : 'Tire au sort les deux équipes, côté A et côté B. Tu joues aussi : tu es ajouté si besoin.'}
      </Texte>
      <Bouton
        libelle={
          envoi.type === 'envoi'
            ? 'Tirage…'
            : dejaFait
              ? 'Refaire le tirage'
              : 'Répartir les équipes'
        }
        variante={dejaFait ? 'contour' : 'plein'}
        desactive={envoi.type === 'envoi'}
        onPress={tirer}
      />
      {envoi.type === 'ok' ? <Info>Équipes tirées au sort.</Info> : null}
      {envoi.type === 'erreur' ? <Alerte>{envoi.message}</Alerte> : null}
    </>,
  )
}
