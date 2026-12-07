import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { MatchComponents, PaymentComponents } from '@teamslot/shared'
import { api } from '../api'
import { formatHeure, formatJour, formatMontant } from '../format'
import { INDISPONIBLE, messageServeur, STATUTS, type Match } from '../matchs/commun'
import { trouverTerrain, type Terrain } from '../terrains/donnees'
import Alerte from '../ui/Alerte'
import Champ, { CLASSE_SAISIE } from '../ui/Champ'
import Info from '../ui/Info'

type Participant = MatchComponents['schemas']['Participant']
type Paiement = PaymentComponents['schemas']['Payment']
type DemandeRejoindre = MatchComponents['schemas']['JoinRequest']
// statut 0 : le serveur n'a pas répondu
type Chargement<T> = { statut: number; donnees: T | null }
type Action = { type: 'repos' } | { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

const LIBELLES: Record<Paiement['status'], string> = {
  PENDING: 'en attente',
  COMPLETED: 'payé en ligne',
  ON_SITE_ACCEPTED: 'à régler sur place',
  COLLECTED: 'encaissé sur place',
  FAILED: 'échoué',
  REFUNDED: 'remboursé',
}
// Un paiement accepté confirme le match (payment.completed ou payment.on_site_accepted, puis match.confirmed).
const PAYE: string[] = ['COMPLETED', 'ON_SITE_ACCEPTED', 'COLLECTED']
const UNE_HEURE = 60 * 60 * 1000

async function charger<T>(appel: () => Promise<{ data?: T; response: Response }>): Promise<Chargement<T>> {
  try {
    const { data, response } = await appel()
    return { statut: response.status, donnees: data ?? null }
  } catch {
    return { statut: 0, donnees: null }
  }
}

/**
 * Page d'un match, reprise de apps/web (SCRUM-154). Elle lit le match par GET /matches/{id} (SCRUM-77), donc elle
 * marche aussi après un rechargement ou depuis « Mes matchs » et les notifications. Le serveur décide de tout :
 * un match auquel je ne participe pas répond 404, et les actions d'organisateur répondent 403 aux autres.
 * Les sections d'organisateur ne s'affichent que si le serveur m'a donné les demandes pour rejoindre (200).
 */
export default function PageMatch() {
  const { matchId = '' } = useParams()
  const [match, setMatch] = useState<Chargement<Match> | null>(null)
  const [terrain, setTerrain] = useState<Terrain | null>(null)
  const [rechargement, setRechargement] = useState(0)
  const [participants, setParticipants] = useState<Chargement<Participant[]> | null>(null)
  const [paiement, setPaiement] = useState<Chargement<Paiement> | null>(null)
  const [demandes, setDemandes] = useState<Chargement<DemandeRejoindre[]> | null>(null)
  const [surnom, setSurnom] = useState('')
  const [ajout, setAjout] = useState<Action>({ type: 'repos' })
  const [reglement, setReglement] = useState<Action>({ type: 'repos' })
  const [places, setPlaces] = useState('')
  const [ouverture, setOuverture] = useState<Action>({ type: 'repos' })
  const [acceptation, setAcceptation] = useState<Action>({ type: 'repos' })
  const [annulation, setAnnulation] = useState<'repos' | 'confirmer' | 'envoi' | 'fait'>('repos')
  const [erreurAnnulation, setErreurAnnulation] = useState<string | null>(null)
  const idPlaces = useId()

  useEffect(() => {
    let annule = false // une réponse en retard ne doit pas écraser la plus récente
    const chemin = { params: { path: { id: matchId } } }
    charger(() => api.match.GET('/api/v1/matches/{id}', chemin)).then((m) => {
      if (annule) return
      setMatch(m)
      if (m.donnees?.venueId)
        trouverTerrain(m.donnees.venueId).then((t) => {
          if (!annule) setTerrain(t && t !== 'inconnu' ? t : null)
        })
    })
    charger(() => api.match.GET('/api/v1/matches/{id}/participants', chemin)).then((p) => {
      if (!annule) setParticipants(p)
    })
    charger(() => api.match.GET('/api/v1/matches/{id}/join-requests', chemin)).then((d) => {
      if (!annule) setDemandes(d)
    })
    charger(() => api.payment.GET('/api/v1/payments/{matchId}', { params: { path: { matchId } } })).then((p) => {
      if (!annule) setPaiement(p)
    })
    return () => {
      annule = true
    }
  }, [matchId, rechargement])

  if (match === null) return <Cadre>{<p className="mt-8 text-sauge">Chargement…</p>}</Cadre>
  if (!match.donnees)
    return (
      <Cadre>
        <div className="mt-8">
          <Alerte>
            {match.statut === 404
              ? 'Match introuvable, ou tu n’y participes pas.'
              : 'Impossible de charger le match. Réessaie dans un instant.'}
          </Alerte>
        </div>
      </Cadre>
    )

  const m = match.donnees
  const organisateur = demandes?.statut === 200
  const statutPaiement = paiement?.donnees?.status
  const confirme = statutPaiement !== undefined && PAYE.includes(statutPaiement)
  const annule = annulation === 'fait' || m.status === 'CANCELLED'
  const statutAffiche = annule ? 'Annulé' : confirme ? 'Confirmé' : (STATUTS[m.status] ?? m.status)

  async function agir(
    action: Action,
    fixer: (a: Action) => void,
    appel: () => Promise<{ error?: unknown; response: Response }>,
    succes: () => void,
  ) {
    if (action.type === 'envoi') return
    fixer({ type: 'envoi' })
    try {
      const { error, response } = await appel()
      if (response.ok) {
        fixer({ type: 'ok' })
        succes()
      } else fixer({ type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      fixer({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  const recharger = () => setRechargement((n) => n + 1)
  const chemin = { params: { path: { id: matchId } } }

  function ajouter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const nom = surnom.trim()
    if (nom === '') return
    // ni téléphone ni e-mail pour un invité
    agir(ajout, setAjout, () => api.match.POST('/api/v1/matches/{id}/participants', { ...chemin, body: { guestName: nom } }), () => {
      setSurnom('')
      recharger()
    })
  }

  function ouvrirPlaces(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const nombre = Number(places)
    if (!Number.isInteger(nombre) || nombre < 1) return
    agir(ouverture, setOuverture, () => api.match.POST('/api/v1/matches/{id}/open-spots', { ...chemin, body: { openSpots: nombre } }), () => {
      setPlaces('')
      recharger()
    })
  }

  function accepter(userId: string) {
    agir(
      acceptation,
      setAcceptation,
      () => api.match.POST('/api/v1/matches/{id}/join-requests/{userId}/accept', { params: { path: { id: matchId, userId } } }),
      recharger,
    )
  }

  function regler(mode: 'online' | 'on-site') {
    // Aucun corps, donc aucun montant : le serveur connaît le prix.
    const p = { params: { path: { matchId } } }
    agir(
      reglement,
      setReglement,
      () =>
        mode === 'online'
          ? api.payment.POST('/api/v1/payments/{matchId}/online', p)
          : api.payment.POST('/api/v1/payments/{matchId}/on-site', p),
      recharger,
    )
  }

  async function annuler() {
    if (annulation === 'envoi') return
    setAnnulation('envoi')
    setErreurAnnulation(null)
    try {
      const { error, response } = await api.match.POST('/api/v1/matches/{id}/cancel', chemin)
      if (response.ok) setAnnulation('fait')
      else {
        setAnnulation('repos')
        setErreurAnnulation(messageServeur(response.status, error))
      }
    } catch {
      setAnnulation('repos')
      setErreurAnnulation(INDISPONIBLE)
    }
  }

  return (
    <Cadre>
      <p className="mt-3 text-lg text-sauge">
        {terrain?.name ?? 'Terrain'}
        {m.startsAt && (
          <>
            {' '}
            · {formatJour(m.startsAt)}, {formatHeure(m.startsAt)} –{' '}
            {formatHeure(new Date(new Date(m.startsAt).getTime() + UNE_HEURE).toISOString())}
          </>
        )}
      </p>
      <dl className="mt-6 grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
        <dt className="font-semibold text-papier">Statut</dt>
        <dd className="text-papier">{statutAffiche}</dd>
        {m.totalPrice && (
          <>
            <dt className="font-semibold text-papier">Prix</dt>
            <dd className="text-papier">{formatMontant(m.totalPrice)}</dd>
          </>
        )}
        {m.openSpots > 0 && (
          <>
            <dt className="font-semibold text-papier">Places ouvertes</dt>
            <dd className="text-papier">{m.openSpots}</dd>
          </>
        )}
      </dl>

      <Section titre="Les joueurs">
        {participants === null && <p className="text-sauge">Chargement…</p>}
        {participants && participants.donnees === null && <Alerte>Impossible de charger les participants.</Alerte>}
        {participants?.donnees?.length === 0 && <p className="text-sauge">Personne d’autre pour l’instant.</p>}
        {participants?.donnees && participants.donnees.length > 0 && (
          <ul className="flex flex-col gap-1 text-papier">
            {participants.donnees.map((p) => (
              <li key={p.id}>
                {p.guestName ?? 'Joueur avec compte'}
                {p.side && <span className="text-sauge"> · côté {p.side}</span>}
              </li>
            ))}
          </ul>
        )}
        {organisateur && !annule && (
          <form onSubmit={ajouter} noValidate className="mt-4 flex flex-col gap-3">
            <Champ
              libelle="Surnom d’un ami"
              name="guestName"
              maxLength={40}
              value={surnom}
              onChange={(e) => setSurnom(e.target.value)}
              aide="Un ami sans compte : seul son surnom est gardé, ni téléphone ni e-mail."
            />
            <button type="submit" disabled={ajout.type === 'envoi' || surnom.trim() === ''} className="lien-secondaire self-start">
              {ajout.type === 'envoi' ? 'Ajout…' : 'Ajouter cet ami'}
            </button>
            {ajout.type === 'erreur' && <Alerte>{ajout.message}</Alerte>}
            {ajout.type === 'ok' && <Info>Ami ajouté.</Info>}
          </form>
        )}
      </Section>

      {organisateur && (
        <Section titre="Compléter mon groupe">
          {!annule && (
            <form onSubmit={ouvrirPlaces} aria-label="Ouvrir des places" noValidate className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={idPlaces} className="text-sm font-semibold text-papier">
                  Places à ouvrir
                </label>
                <input
                  id={idPlaces}
                  type="number"
                  name="openSpots"
                  min={1}
                  max={(m.maxPlayers ?? 10) - 1}
                  step={1}
                  value={places}
                  onChange={(e) => setPlaces(e.target.value)}
                  className={`${CLASSE_SAISIE} w-28 border-sauge/35 hover:border-sauge/60`}
                />
              </div>
              <button type="submit" disabled={ouverture.type === 'envoi'} className="lien-secondaire">
                {ouverture.type === 'envoi' ? 'Ouverture…' : 'Ouvrir des places'}
              </button>
            </form>
          )}
          {ouverture.type === 'erreur' && <Alerte>{ouverture.message}</Alerte>}
          {ouverture.type === 'ok' && <Info>Places ouvertes : d’autres joueurs peuvent demander à venir.</Info>}

          <h3 className="mt-6 font-bold text-papier">Demandes pour rejoindre</h3>
          {demandes?.donnees?.length === 0 && <p className="text-sauge">Aucune demande pour l’instant.</p>}
          {demandes?.donnees && demandes.donnees.length > 0 && (
            <ul aria-label="Demandes pour rejoindre" className="flex flex-col gap-2">
              {demandes.donnees.map((d) => (
                <li key={d.userId} className="flex flex-wrap items-center gap-4 text-papier">
                  Joueur avec compte · demande à {formatHeure(d.requestedAt)}
                  {!annule && (
                    <button type="button" disabled={acceptation.type === 'envoi'} onClick={() => accepter(d.userId)} className="lien-secondaire">
                      Accepter
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {acceptation.type === 'erreur' && <Alerte>{acceptation.message}</Alerte>}
          {acceptation.type === 'ok' && <Info>Joueur ajouté au match.</Info>}
        </Section>
      )}

      {paiement && paiement.statut !== 403 && (
        <Section titre="Paiement">
          {paiement.donnees && <p className="text-papier">Paiement : {LIBELLES[paiement.donnees.status]}</p>}
          {paiement.statut === 404 && (
            <p className="text-sauge">
              Le paiement se prépare…{' '}
              <button type="button" onClick={recharger} className="lien-secondaire">
                Actualiser
              </button>
            </p>
          )}
          {paiement.donnees === null && paiement.statut !== 404 && <Alerte>Impossible de lire le paiement.</Alerte>}
          {paiement.donnees && !annule && !confirme && (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <button type="button" disabled={reglement.type === 'envoi'} onClick={() => regler('online')} className="bouton-principal disabled:opacity-50">
                Payer en ligne
              </button>
              {terrain?.acceptsOnSitePayment && (
                <button type="button" disabled={reglement.type === 'envoi'} onClick={() => regler('on-site')} className="lien-secondaire">
                  Payer sur place
                </button>
              )}
            </div>
          )}
          {reglement.type === 'erreur' && <Alerte>{reglement.message}</Alerte>}
        </Section>
      )}

      {organisateur && (
        <Section titre="Annuler">
          {annule ? (
            <Info>Match annulé. Le créneau sera libéré ; un paiement en ligne déjà effectué sera remboursé.</Info>
          ) : annulation === 'confirmer' || annulation === 'envoi' ? (
            <div role="group" aria-label="Confirmer l’annulation" className="flex flex-wrap items-center gap-4">
              <span className="text-papier">Annuler ce match ?</span>
              <button type="button" onClick={annuler} disabled={annulation === 'envoi'} className="bouton-principal disabled:opacity-50">
                Oui, annuler
              </button>
              <button type="button" onClick={() => setAnnulation('repos')} className="lien-secondaire">
                Non, le garder
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setAnnulation('confirmer')} className="lien-secondaire">
              Annuler le match
            </button>
          )}
          {erreurAnnulation && <Alerte>{erreurAnnulation}</Alerte>}
        </Section>
      )}
    </Cadre>
  )
}

function Cadre({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
      <p>
        <Link to="/mes-matchs" className="lien-secondaire">
          ← Mes matchs
        </Link>
      </p>
      <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-papier">Ton match</h1>
      {children}
    </main>
  )
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="mt-10 flex flex-col gap-3 border-t border-sauge/15 pt-8">
      <h2 className="text-2xl font-bold text-papier">{titre}</h2>
      {children}
    </section>
  )
}
