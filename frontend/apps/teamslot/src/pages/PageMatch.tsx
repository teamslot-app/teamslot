import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import type { MatchComponents, PaymentComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'
import { formatChiffre, formatHeure, formatJour } from '../format'
import { INDISPONIBLE, messageServeur, STATUTS, type Match } from '../matchs/commun'
import ApresMatch from '../matchs/ApresMatch'
import Defi from '../matchs/Defi'
import Repartition from '../matchs/Repartition'
import { resumeStats, useStatsJoueurs } from '../matchs/statsJoueurs'
import { lireRetourStripe, payerEnLigne } from '../matchs/paiementEnLigne'
import Avatar from '../joueurs/Avatar'
import RechercheJoueur from '../joueurs/RechercheJoueur'
import { useResumes, type Joueur } from '../joueurs/resumes'
import { trouverTerrain, type Terrain } from '../terrains/donnees'
import Alerte from '@teamslot/ui/ui/Alerte'
import Champ, { CLASSE_SAISIE } from '@teamslot/ui/ui/Champ'
import EnTetePage, { Chiffre } from '@teamslot/ui/ui/EnTetePage'
import Info from '@teamslot/ui/ui/Info'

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
  const retourStripe = lireRetourStripe(useLocation().search)
  const [match, setMatch] = useState<Chargement<Match> | null>(null)
  const [terrain, setTerrain] = useState<Terrain | null>(null)
  const [rechargement, setRechargement] = useState(0)
  const [participants, setParticipants] = useState<Chargement<Participant[]> | null>(null)
  const [paiement, setPaiement] = useState<Chargement<Paiement> | null>(null)
  const [demandes, setDemandes] = useState<Chargement<DemandeRejoindre[]> | null>(null)
  const [inscrit, setInscrit] = useState<Joueur | null>(null)
  const [sansCompte, setSansCompte] = useState(false)
  const [surnom, setSurnom] = useState('')
  const [ajout, setAjout] = useState<Action>({ type: 'repos' })
  const [reglement, setReglement] = useState<Action>({ type: 'repos' })
  const [places, setPlaces] = useState('')
  const [ouverture, setOuverture] = useState<Action>({ type: 'repos' })
  const [acceptation, setAcceptation] = useState<Action>({ type: 'repos' })
  const [annulation, setAnnulation] = useState<'repos' | 'confirmer' | 'envoi' | 'fait'>('repos')
  const [erreurAnnulation, setErreurAnnulation] = useState<string | null>(null)
  const [ouvertA] = useState(() => Date.now()) // heure d'ouverture de la page : le tirage se fait avant le match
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

  // Retour de Stripe : le webhook confirme le paiement en quelques secondes, on relit jusqu'à 5 fois.
  const enAttenteStripe = retourStripe === 'ok' && paiement?.donnees?.status === 'PENDING'
  useEffect(() => {
    if (!enAttenteStripe || rechargement >= 5) return
    const minuteur = setTimeout(() => setRechargement((n) => n + 1), 2000)
    return () => clearTimeout(minuteur)
  }, [enAttenteStripe, rechargement])

  const idsJoueurs = [
    ...(participants?.donnees ?? []).flatMap((p) => (p.userId ? [p.userId] : [])),
    ...(demandes?.donnees ?? []).map((d) => d.userId),
  ]
  const stats = useStatsJoueurs(idsJoueurs)
  const resumes = useResumes(idsJoueurs)

  if (match === null) return <Cadre accroche="Chargement du match…" />
  if (!match.donnees)
    return (
      <Cadre accroche="Le match n’a pas pu être affiché.">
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

  /** Surnom de l'invité ou du joueur inscrit ; « Joueur avec compte » s'il n'a pas pu être lu. */
  const nomJoueur = (invite: string | null | undefined, id: string | null | undefined) =>
    invite ?? (id ? resumes.get(id)?.displayName : undefined) ?? 'Joueur avec compte'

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

  function ajouterInscrit() {
    if (!inscrit) return
    const body = { userId: inscrit.id }
    agir(ajout, setAjout, () => api.match.POST('/api/v1/matches/{id}/participants', { ...chemin, body }), () => {
      setInscrit(null)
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
          ? payerEnLigne(matchId)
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

  const fin = m.startsAt ? new Date(new Date(m.startsAt).getTime() + UNE_HEURE).toISOString() : null
  const joueurs = participants?.donnees ?? null
  const aVenir = m.startsAt != null && new Date(m.startsAt).getTime() > ouvertA

  return (
    <Cadre
      surtitre={`Match · ${statutAffiche}`}
      accroche={
        <>
          {terrain?.name ?? 'Terrain'}
          {m.startsAt && fin && (
            <>
              {' '}
              · {formatJour(m.startsAt)}, {formatHeure(m.startsAt)} – {formatHeure(fin)}
            </>
          )}
        </>
      }
      chiffres={
        <>
          {m.startsAt && <Chiffre valeur={formatHeure(m.startsAt)} legende="coup d’envoi" />}
          <Chiffre valeur={statutAffiche} legende="statut" />
          {m.totalPrice && (
            <Chiffre valeur={`${formatChiffre(m.totalPrice)} ${m.totalPrice.currency}`} legende="prix du match" />
          )}
          {joueurs && <Chiffre valeur={`${joueurs.length}/${m.maxPlayers ?? 10}`} legende="joueurs inscrits" />}
          {m.openSpots > 0 && (
            <Chiffre valeur={String(m.openSpots)} legende={m.openSpots > 1 ? 'places ouvertes' : 'place ouverte'} />
          )}
        </>
      }
    >
      <div className="mt-4 grid gap-x-12 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div>
          {import.meta.env.VITE_CHAT_ENABLED === 'true' && <Link to={'/discussions/' + matchId} className="bouton-contour mt-8">Discussion du match</Link>}
          <Section titre="Les joueurs">
            {participants === null && <p className="text-sauge">Chargement…</p>}
            {participants && participants.donnees === null && <Alerte>Impossible de charger les participants.</Alerte>}
            {participants?.donnees?.length === 0 && <p className="text-sauge">Personne d’autre pour l’instant.</p>}
            {participants?.donnees && participants.donnees.length > 0 && (
              <ol className="divide-y divide-sauge/15 border-y border-sauge/15">
                {participants.donnees.map((p, i) => (
                  <li key={p.id} className="flex min-h-14 items-center gap-5 py-3">
                    <span aria-hidden="true" className="font-titre text-2xl font-extrabold text-sauge/50 tabular-nums">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {p.userId && resumes.has(p.userId) && (
                      <Avatar id={p.userId} nom={resumes.get(p.userId)!.displayName} aUnePhoto={resumes.get(p.userId)!.hasPhoto} />
                    )}
                    <span className="flex flex-col">
                      <span className="font-semibold text-papier">{nomJoueur(p.guestName, p.userId)}</span>
                      <span className="text-xs tracking-widest text-sauge uppercase">
                        {p.guestName ? 'invité' : 'compte TeamSlot'}
                        {p.side && <> · côté {p.side}</>}
                      </span>
                      {p.userId && stats.has(p.userId) && (
                        <span className="text-sm text-sauge">{resumeStats(stats.get(p.userId)!)}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {organisateur && !annule && (
              <div className="mt-4 flex flex-col gap-4">
                <RechercheJoueur
                  libelle="Ajouter un joueur TeamSlot"
                  exclus={(joueurs ?? []).flatMap((p) => (p.userId ? [p.userId] : []))}
                  choix={inscrit}
                  surChoix={setInscrit}
                />
                {inscrit && (
                  <button type="button" disabled={ajout.type === 'envoi'} onClick={ajouterInscrit} className="bouton-contour self-start disabled:opacity-50">
                    {ajout.type === 'envoi' ? 'Ajout…' : `Ajouter ${inscrit.displayName}`}
                  </button>
                )}
                <button
                  type="button"
                  aria-expanded={sansCompte}
                  onClick={() => setSansCompte((v) => !v)}
                  className="lien-secondaire self-start"
                >
                  Mon ami n’a pas de compte
                </button>
                {sansCompte && (
                  <form onSubmit={ajouter} noValidate className="flex flex-col gap-3">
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
                  </form>
                )}
                {ajout.type === 'erreur' && <Alerte>{ajout.message}</Alerte>}
                {ajout.type === 'ok' && <Info>Ami ajouté.</Info>}
              </div>
            )}
          </Section>

          {!annule && organisateur && aVenir && joueurs && (confirme || m.status === 'CONFIRMED') && (
            <Repartition
              matchId={matchId}
              participants={joueurs}
              surReparti={recharger}
              section={(titre, contenu) => <Section titre={titre}>{contenu}</Section>}
            />
          )}

          {!annule && organisateur && (
            <Defi
              matchId={matchId}
              rechargement={rechargement}
              section={(titre, contenu) => <Section titre={titre}>{contenu}</Section>}
            />
          )}

          {!annule && (
            <ApresMatch
              matchId={matchId}
              participants={joueurs}
              resumes={resumes}
              rechargement={rechargement}
              section={(titre, contenu) => <Section titre={titre}>{contenu}</Section>}
            />
          )}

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
                      <span className="flex flex-col">
                        <span>{nomJoueur(null, d.userId)} · demande à {formatHeure(d.requestedAt)}</span>
                        {stats.has(d.userId) && (
                          <span className="text-sm text-sauge">{resumeStats(stats.get(d.userId)!)}</span>
                        )}
                      </span>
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
        </div>

        <aside aria-label="Paiement et annulation" className="lg:sticky lg:top-8">
          {paiement && paiement.statut !== 403 && (
            <Section titre="Paiement">
              {paiement.donnees && (
                <p className="flex items-center gap-3 text-papier">
                  <span aria-hidden="true" className={`size-2.5 ${confirme ? 'bg-citron' : 'border border-sauge'}`} />
                  Paiement : {LIBELLES[paiement.donnees.status]}
                </p>
              )}
              {retourStripe === 'ok' && !confirme && (
                <Info>Paiement envoyé à Stripe : la confirmation arrive dans quelques secondes.</Info>
              )}
              {retourStripe === 'annule' && !confirme && <Info>Paiement Stripe annulé : rien n’a été débité.</Info>}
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
                    <button type="button" disabled={reglement.type === 'envoi'} onClick={() => regler('on-site')} className="bouton-contour disabled:opacity-50">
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
        </aside>
      </div>
    </Cadre>
  )
}

type PropsCadre = { surtitre?: string; accroche: ReactNode; chiffres?: ReactNode; children?: ReactNode }

function Cadre({ surtitre = 'Match', accroche, chiffres, children }: PropsCadre) {
  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <p className="mb-8">
        <Link to="/mes-matchs" className="lien-secondaire">
          ← Mes matchs
        </Link>
      </p>
      <EnTetePage surtitre={surtitre} titre="Ton match" accroche={accroche} chiffres={chiffres} />
      {children}
    </main>
  )
}

/** Une rubrique de la page : petit titre en capitales citron, comme les surtitres. */
function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="mt-10 flex flex-col gap-4">
      <h2 className="text-sm font-semibold tracking-[0.2em] text-citron uppercase">{titre}</h2>
      {children}
    </section>
  )
}
