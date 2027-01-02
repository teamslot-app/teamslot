import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { MatchComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'
import { formatHeure, formatJour } from '../format'
import { INDISPONIBLE, messageServeur } from './commun'
import Avatar from '../joueurs/Avatar'
import type { Joueur } from '../joueurs/resumes'
import Alerte from '@teamslot/ui/ui/Alerte'
import Info from '@teamslot/ui/ui/Info'
import { CLASSE_SAISIE } from '@teamslot/ui/ui/Champ'

type Participant = MatchComponents['schemas']['Participant']
type Etat = MatchComponents['schemas']['CompetitionState']
type Envoi = { type: 'repos' } | { type: 'envoi' } | { type: 'erreur'; message: string }

const JOUEURS: Participant['status'][] = ['INVITED', 'CONFIRMED']

/** Nom affiché d'un participant : surnom, « Toi », ou numéro dans la liste si les surnoms n'ont pas pu être lus. */
function nomDuJoueur(p: Participant, index: number, moi: string | null, surnom?: string): string {
  if (p.guestName) return p.guestName
  if (moi && p.userId === moi) return 'Toi'
  return surnom ?? `Joueur ${String(index + 1).padStart(2, '0')}`
}

type Props = {
  matchId: string
  participants: Participant[] | null
  /** Surnom et photo des joueurs avec compte, par identifiant. */
  resumes: Map<string, Joueur>
  /** Appelé après une saisie réussie, pour relire la page. */
  rechargement: number
  section: (titre: string, contenu: ReactNode) => ReactNode
}

/**
 * Après le match (SCRUM-165, SCRUM-166) : score, vote du MVP et absents, lus par GET /matches/{id}/competition.
 * Le serveur dit ce que je peux faire (canSubmitResult, canVote, canReportNoShows) : la page n'invente aucune règle.
 * Rien ne s'affiche si le serveur refuse la lecture (ni organisateur ni participant) ou ne répond pas.
 */
export default function ApresMatch({ matchId, participants, resumes, rechargement, section }: Props) {
  const [etat, setEtat] = useState<Etat | null>(null)
  // Heure de la lecture : le rendu ne lit jamais l'horloge (rendu pur).
  const [luA, setLuA] = useState(0)
  const [moi, setMoi] = useState<string | null>(null)
  const [relire, setRelire] = useState(0)
  const [scoreA, setScoreA] = useState('')
  const [scoreB, setScoreB] = useState('')
  const [candidat, setCandidat] = useState('')
  const [absents, setAbsents] = useState<string[]>([])
  const [confirmerAbsents, setConfirmerAbsents] = useState(false)
  const [envoiScore, setEnvoiScore] = useState<Envoi>({ type: 'repos' })
  const [envoiVote, setEnvoiVote] = useState<Envoi>({ type: 'repos' })
  const [envoiAbsents, setEnvoiAbsents] = useState<Envoi>({ type: 'repos' })

  useEffect(() => {
    let annule = false
    api.match
      .GET('/api/v1/matches/{id}/competition', { params: { path: { id: matchId } } })
      .then(({ data }) => {
        if (annule) return
        setEtat(data ?? null)
        setLuA(Date.now())
      })
      .catch(() => {
        if (!annule) setEtat(null)
      })
    return () => {
      annule = true
    }
  }, [matchId, rechargement, relire])

  useEffect(() => {
    let annule = false
    api.identity
      .GET('/api/v1/users/me')
      .then(({ data }) => {
        if (!annule) setMoi(data?.id ?? null)
      })
      .catch(() => undefined)
    return () => {
      annule = true
    }
  }, [])

  if (!etat) return null

  const joueurs = (participants ?? []).filter((p) => JOUEURS.includes(p.status))
  const nom = (id: string) => {
    const i = joueurs.findIndex((p) => p.id === id)
    return i >= 0 ? nomDuJoueur(joueurs[i], i, moi, resumes.get(joueurs[i].userId ?? '')?.displayName) : 'un joueur'
  }
  const chemin = { params: { path: { id: matchId } } }

  async function envoyer(
    fixer: (e: Envoi) => void,
    appel: () => Promise<{ error?: unknown; response: Response }>,
    succes: () => void,
  ) {
    fixer({ type: 'envoi' })
    try {
      const { error, response } = await appel()
      if (response.ok) {
        fixer({ type: 'repos' })
        succes()
        setRelire((n) => n + 1)
      } else fixer({ type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      fixer({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  function saisirScore(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const a = Number(scoreA)
    const b = Number(scoreB)
    const valide = (n: number) => scoreA !== '' && scoreB !== '' && Number.isInteger(n) && n >= 0 && n <= 99
    if (!valide(a) || !valide(b) || envoiScore.type === 'envoi') return
    envoyer(setEnvoiScore, () => api.match.POST('/api/v1/matches/{id}/result', { ...chemin, body: { scoreA: a, scoreB: b } }), () => {
      setScoreA('')
      setScoreB('')
    })
  }

  function voter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (candidat === '' || envoiVote.type === 'envoi') return
    envoyer(setEnvoiVote, () => api.match.POST('/api/v1/matches/{id}/mvp-votes', { ...chemin, body: { candidateParticipantId: candidat } }), () =>
      setCandidat(''),
    )
  }

  function signalerAbsents() {
    if (absents.length === 0 || envoiAbsents.type === 'envoi') return
    envoyer(setEnvoiAbsents, () => api.match.POST('/api/v1/matches/{id}/no-shows', { ...chemin, body: { participantIds: absents } }), () => {
      setAbsents([])
      setConfirmerAbsents(false)
    })
  }

  const pasCommence = !etat.voteOpen && !etat.voteClosed && new Date(etat.voteOpensAt).getTime() > luA
  if (pasCommence) {
    return section(
      'Après le match',
      <p className="text-sauge">
        Score, vote du joueur du match et absents s’ouvrent au coup d’envoi, {formatJour(etat.voteOpensAt)} à{' '}
        {formatHeure(etat.voteOpensAt)}.
      </p>,
    )
  }

  const candidats = joueurs.filter((p) => !(moi && p.userId === moi))
  const r = etat.result

  return (
    <>
      {section(
        'Score',
        <>
          {r?.status === 'CONFIRMED' && (
            <p className="font-titre text-4xl font-extrabold text-papier tabular-nums">
              {r.scoreA} – {r.scoreB}
              <span className="ml-3 align-middle text-xs font-semibold tracking-widest text-citron uppercase">confirmé</span>
            </p>
          )}
          {r?.status === 'SUBMITTED' && (
            <p className="text-papier">
              Score saisi : {r.scoreA} – {r.scoreB}, en attente de l’autre capitaine.
            </p>
          )}
          {r?.status === 'DISPUTED' && <Alerte>Les deux capitaines ont saisi des scores différents : corrigez votre saisie.</Alerte>}
          {!r && !etat.canSubmitResult && <p className="text-sauge">Pas encore de score.</p>}
          {etat.canSubmitResult && (
            <form onSubmit={saisirScore} aria-label="Saisir le score" noValidate className="flex flex-wrap items-end gap-4">
              <ChampScore libelle="Côté A" valeur={scoreA} changer={setScoreA} />
              <ChampScore libelle="Côté B" valeur={scoreB} changer={setScoreB} />
              <button type="submit" disabled={envoiScore.type === 'envoi'} className="bouton-principal disabled:opacity-50">
                {envoiScore.type === 'envoi' ? 'Envoi…' : 'Enregistrer le score'}
              </button>
            </form>
          )}
          {envoiScore.type === 'erreur' && <Alerte>{envoiScore.message}</Alerte>}
        </>,
      )}

      {section(
        'Joueur du match',
        <>
          {etat.voteClosed &&
            (etat.mvpParticipantIds.length > 0 ? (
              <p className="text-papier">
                <span aria-hidden="true">🏆 </span>
                {etat.mvpParticipantIds.length > 1 ? 'Ex æquo : ' : 'MVP : '}
                <strong>{etat.mvpParticipantIds.map(nom).join(', ')}</strong>
              </p>
            ) : (
              <p className="text-sauge">Vote terminé, sans élu.</p>
            ))}
          {!etat.voteClosed && etat.myVoteParticipantId && (
            <Info>{`Tu as voté pour ${nom(etat.myVoteParticipantId)}. Résultat ${formatJour(etat.voteClosesAt)} à ${formatHeure(etat.voteClosesAt)}.`}</Info>
          )}
          {etat.canVote && candidats.length > 0 && (
            <form onSubmit={voter} aria-label="Voter pour le joueur du match" className="flex flex-col gap-3">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm text-sauge">
                  Une seule voix, pas pour toi-même. Vote ouvert jusqu’au {formatJour(etat.voteClosesAt)} à {formatHeure(etat.voteClosesAt)}.
                </legend>
                {candidats.map((p) => (
                  <label key={p.id} className="flex items-center gap-3 text-papier">
                    <input type="radio" name="mvp" value={p.id} checked={candidat === p.id} onChange={() => setCandidat(p.id)} />
                    <Avatar id={p.userId ?? undefined} nom={nom(p.id)} aUnePhoto={resumes.get(p.userId ?? '')?.hasPhoto} />
                    {nom(p.id)}
                  </label>
                ))}
              </fieldset>
              <button type="submit" disabled={candidat === '' || envoiVote.type === 'envoi'} className="bouton-principal self-start disabled:opacity-50">
                {envoiVote.type === 'envoi' ? 'Envoi…' : 'Voter'}
              </button>
            </form>
          )}
          {etat.canVote && candidats.length === 0 && <p className="text-sauge">Aucun autre joueur à élire.</p>}
          {!etat.voteOpen && !etat.voteClosed && !etat.myVoteParticipantId && <p className="text-sauge">Le vote est fermé.</p>}
          {envoiVote.type === 'erreur' && <Alerte>{envoiVote.message}</Alerte>}
        </>,
      )}

      {(etat.canReportNoShows || etat.noShowParticipantIds.length > 0) &&
        section(
          'Absents',
          <>
            {etat.noShowParticipantIds.length > 0 && (
              <p className="text-papier">Signalés absents : {etat.noShowParticipantIds.map(nom).join(', ')}.</p>
            )}
            {etat.canReportNoShows && (
              <div className="flex flex-col gap-3">
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm text-sauge">
                    Coche les joueurs qui ne sont pas venus. Une seule fois, avant le score : ils ne compteront pas comme ayant joué.
                  </legend>
                  {joueurs.map((p) => (
                    <label key={p.id} className="flex items-center gap-3 text-papier">
                      <input
                        type="checkbox"
                        checked={absents.includes(p.id)}
                        onChange={(e) => setAbsents((a) => (e.target.checked ? [...a, p.id] : a.filter((x) => x !== p.id)))}
                      />
                      {nom(p.id)}
                    </label>
                  ))}
                </fieldset>
                {confirmerAbsents ? (
                  <div role="group" aria-label="Confirmer les absents" className="flex flex-wrap items-center gap-4">
                    <span className="text-papier">
                      Signaler {absents.length} absent{absents.length > 1 ? 's' : ''} ? Impossible à modifier ensuite.
                    </span>
                    <button type="button" onClick={signalerAbsents} disabled={envoiAbsents.type === 'envoi'} className="bouton-principal disabled:opacity-50">
                      Oui, signaler
                    </button>
                    <button type="button" onClick={() => setConfirmerAbsents(false)} className="lien-secondaire">
                      Non
                    </button>
                  </div>
                ) : (
                  <button type="button" disabled={absents.length === 0} onClick={() => setConfirmerAbsents(true)} className="lien-secondaire self-start disabled:opacity-50">
                    Signaler les absents
                  </button>
                )}
              </div>
            )}
            {envoiAbsents.type === 'erreur' && <Alerte>{envoiAbsents.message}</Alerte>}
          </>,
        )}
    </>
  )
}

function ChampScore({ libelle, valeur, changer }: { libelle: string; valeur: string; changer: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-papier">
      {libelle}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={99}
        step={1}
        value={valeur}
        onChange={(e) => changer(e.target.value)}
        className={`${CLASSE_SAISIE} w-24 border-sauge/35 hover:border-sauge/60`}
      />
    </label>
  )
}
