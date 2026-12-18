import { useEffect, useState, type ReactNode } from 'react'
import type { MatchComponents, TeamComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'
import { INDISPONIBLE, messageServeur } from './commun'
import Alerte from '@teamslot/ui/ui/Alerte'
import Info from '@teamslot/ui/ui/Info'

type Etat = MatchComponents['schemas']['CompetitionState']
type Equipe = TeamComponents['schemas']['Team']
type Envoi = { type: 'repos' } | { type: 'envoi' } | { type: 'erreur'; message: string }

type Props = {
  matchId: string
  rechargement: number
  section: (titre: string, contenu: ReactNode) => ReactNode
}

/** Nom d'une équipe : une des miennes, sinon lu chez team-service. */
async function nomEquipe(id: string, miennes: Equipe[]): Promise<string> {
  const mienne = miennes.find((e) => e.id === id)
  if (mienne) return mienne.name
  try {
    const { data } = await api.team.GET('/api/v1/teams/{id}', { params: { path: { id } } })
    return data?.name ?? 'une équipe'
  } catch {
    return 'une équipe'
  }
}

/**
 * SCRUM-168 : défi entre équipes depuis la fiche du match. L'organisateur capitaine lance un défi public (visible
 * des autres capitaines, onglet Équipes) ; ensuite la page montre où en est le défi. Le serveur dit si je peux
 * défier (canChallenge) et vérifie que je suis capitaine de l'équipe choisie.
 */
export default function Defi({ matchId, rechargement, section }: Props) {
  const [etat, setEtat] = useState<Etat | null>(null)
  const [capitaine, setCapitaine] = useState<Equipe[]>([])
  const [noms, setNoms] = useState<{ equipe: string; adverse: string | null } | null>(null)
  const [choix, setChoix] = useState('')
  const [relire, setRelire] = useState(0)
  const [envoi, setEnvoi] = useState<Envoi>({ type: 'repos' })

  useEffect(() => {
    let annule = false
    Promise.all([
      api.match.GET('/api/v1/matches/{id}/competition', { params: { path: { id: matchId } } }),
      api.team.GET('/api/v1/teams'),
      api.identity.GET('/api/v1/users/me'),
    ])
      .then(async ([competition, equipes, moi]) => {
        const e = competition.data ?? null
        const miennes = equipes.data ?? []
        const mesEquipes = miennes.filter((t) =>
          t.members?.some((m) => m.userId === moi.data?.id && m.role === 'CAPTAIN'),
        )
        const d = e?.challenge
        const n = d
          ? {
              equipe: await nomEquipe(d.teamId, miennes),
              adverse: d.opponentTeamId ? await nomEquipe(d.opponentTeamId, miennes) : null,
            }
          : null
        if (annule) return
        setEtat(e)
        setCapitaine(mesEquipes)
        setChoix((c) => c || mesEquipes[0]?.id || '')
        setNoms(n)
      })
      .catch(() => {
        if (!annule) setEtat(null)
      })
    return () => {
      annule = true
    }
  }, [matchId, rechargement, relire])

  if (!etat || (!etat.challenge && !etat.canChallenge)) return null

  async function defier() {
    if (choix === '' || envoi.type === 'envoi') return
    setEnvoi({ type: 'envoi' })
    try {
      const { error, response } = await api.match.POST('/api/v1/matches/{id}/challenge', {
        params: { path: { id: matchId } },
        body: { teamId: choix, visibility: 'PUBLIC' },
      })
      if (response.ok) {
        setEnvoi({ type: 'repos' })
        setRelire((n) => n + 1)
      } else setEnvoi({ type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      setEnvoi({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  const d = etat.challenge
  return section(
    'Défi entre équipes',
    <>
      {d?.status === 'POSTED' && noms && (
        <Info>
          {d.visibility === 'PUBLIC'
            ? `Défi public de ${noms.equipe} : en attente d’une équipe adverse.`
            : `Défi de ${noms.equipe} envoyé à ${noms.adverse ?? 'une équipe'} : en attente de sa réponse.`}
        </Info>
      )}
      {d?.status === 'ACCEPTED' && noms && (
        <p className="text-papier">
          Match entre équipes : <strong>{noms.equipe}</strong> contre <strong>{noms.adverse ?? 'une équipe'}</strong>.
          Le score sera saisi par les deux capitaines.
        </p>
      )}
      {etat.canChallenge && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-sauge">
            Transforme ce match en défi : les capitaines des autres équipes le verront dans leur onglet Équipes et
            pourront l’accepter avant le coup d’envoi.
          </p>
          {capitaine.length > 1 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm text-sauge">Avec quelle équipe ?</legend>
              {capitaine.map((t) => (
                <label key={t.id} className="flex items-center gap-3 text-papier">
                  <input type="radio" name="equipe-defi" value={t.id} checked={choix === t.id} onChange={() => setChoix(t.id)} />
                  {t.name}
                </label>
              ))}
            </fieldset>
          )}
          <button
            type="button"
            onClick={defier}
            disabled={choix === '' || envoi.type === 'envoi'}
            className="bouton-principal self-start disabled:opacity-50"
          >
            {envoi.type === 'envoi'
              ? 'Envoi…'
              : capitaine.length === 1
                ? `Lancer un défi public avec ${capitaine[0].name}`
                : 'Lancer un défi public'}
          </button>
        </div>
      )}
      {envoi.type === 'erreur' && <Alerte>{envoi.message}</Alerte>}
    </>,
  )
}
