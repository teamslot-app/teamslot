import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { api } from '@teamslot/ui/api'
import { formatChiffre, formatHeure, formatJour, formatMontant } from '../format'
import { payerEnLigne } from '../matchs/paiementEnLigne'
import { trouverTerrain, type Montant, type Terrain } from '../terrains/donnees'
import Alerte from '@teamslot/ui/ui/Alerte'
import { animationsPermises } from '@teamslot/ui/ui/compteur'
import EnTetePage from '@teamslot/ui/ui/EnTetePage'
import FeteBut from '@teamslot/ui/ui/FeteBut'

// statut 0 : le serveur n'a pas répondu
type Prix = { cle: string; statut: number; total: Montant | null; supplement: Montant | null }
type Envoi = { type: 'repos' } | { type: 'envoi' } | { type: 'erreur'; message: string }
type Paiement =
  | { type: 'choix' }
  | { type: 'envoi' }
  | { type: 'pas-pret' }
  | { type: 'erreur'; message: string }
  | { type: 'ok'; mode: 'online' | 'on-site' }

const INDISPONIBLE = 'Service momentanément indisponible. Réessaie dans un instant.'

/** Messages repris de apps/web (SCRUM-97 pour les deux 409). */
function messageReservation(statut: number, erreur: unknown): string {
  if (statut === 409) {
    const type = (erreur as { type?: unknown } | null | undefined)?.type
    return typeof type === 'string' && type.endsWith('/slot-already-started')
      ? 'Ce créneau a déjà commencé : choisis-en un autre.'
      : "Ce créneau vient d'être réservé par quelqu'un d'autre : choisis-en un autre."
  }
  if (statut === 404) return "Ce créneau n'existe plus."
  if (statut === 400) return 'Réservation invalide : choisis un autre créneau.'
  return INDISPONIBLE
}

function messagePaiement(statut: number): string {
  if (statut === 409) return 'Ce match est déjà réglé, ou ce mode de paiement est refusé par le terrain.'
  if (statut === 403) return "Seul l'organisateur du match peut le régler."
  return INDISPONIBLE
}

/**
 * SCRUM-153 : réserver un créneau puis choisir le paiement. À gauche les équipements en option, à droite le « billet »
 * (jour, heure, détail du prix calculé par le serveur, total en grand) avec le bouton de réservation ; une fois le
 * match créé, le choix du paiement en deux grandes options.
 */
export default function Reservation() {
  const { venueId = '', slotId = '' } = useParams()
  const horaire = useLocation().state as { start?: string; end?: string } | null
  // undefined : chargement ; null : erreur ; « inconnu » : terrain absent de la liste
  const [terrain, setTerrain] = useState<Terrain | 'inconnu' | null | undefined>(undefined)
  const [choix, setChoix] = useState<string[]>([])
  const [prix, setPrix] = useState<Prix | null>(null)
  const [envoi, setEnvoi] = useState<Envoi>({ type: 'repos' })
  const [matchId, setMatchId] = useState<string | null>(null)
  const [paiement, setPaiement] = useState<Paiement>({ type: 'choix' })
  const [essai, setEssai] = useState(0)
  // « BUT ! » quand le match est réglé (sauf si l'utilisateur réduit les animations)
  const [fete, setFete] = useState(false)
  const finirFete = useCallback(() => setFete(false), [])
  const cle = `${slotId}|${[...choix].sort().join(',')}`

  useEffect(() => {
    let annule = false
    trouverTerrain(venueId).then((t) => {
      if (!annule) setTerrain(t)
    })
    return () => {
      annule = true
    }
  }, [venueId, essai])

  const terrainId = terrain && terrain !== 'inconnu' ? terrain.id : null

  useEffect(() => {
    if (!terrainId || !slotId) return
    let annule = false // une réponse en retard ne doit pas écraser le prix du dernier choix
    api.venue
      .GET('/api/v1/venues/{id}/price', {
        params: { path: { id: terrainId }, query: { slot: slotId, equipment: choix } },
      })
      .then(({ data, response }) => {
        if (annule) return
        setPrix({ cle, statut: response.status, total: data?.total ?? null, supplement: data?.equipmentTotal ?? null })
      })
      .catch(() => {
        if (!annule) setPrix({ cle, statut: 0, total: null, supplement: null })
      })
    return () => {
      annule = true
    }
  }, [terrainId, slotId, choix, cle, essai])

  if (terrain === 'inconnu' || !slotId) return <Navigate to="/terrains" replace />

  const courant = prix && prix.cle === cle ? prix : null
  const reserve = matchId !== null
  const verrouille = envoi.type === 'envoi' || reserve

  function basculer(id: string) {
    setChoix((avant) => (avant.includes(id) ? avant.filter((x) => x !== id) : [...avant, id]))
  }

  function reessayer() {
    if (terrain === null) setTerrain(undefined)
    setPrix(null)
    setEssai((n) => n + 1)
  }

  async function reserver() {
    if (!terrain || terrain === 'inconnu' || verrouille) return
    setEnvoi({ type: 'envoi' })
    const equipmentIds = terrain.equipment.filter((e) => choix.includes(e.id)).map((e) => e.id)
    try {
      // Aucun montant n'est envoyé : le serveur recalcule le prix lui-même.
      const { data, error, response } = await api.match.POST('/api/v1/matches', {
        body: { slotId, equipmentIds: equipmentIds.length > 0 ? equipmentIds : undefined },
      })
      if (data) {
        setMatchId(data.id)
        setEnvoi({ type: 'repos' })
      } else {
        setEnvoi({ type: 'erreur', message: messageReservation(response.status, error) })
      }
    } catch {
      setEnvoi({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  async function payer(mode: 'online' | 'on-site') {
    if (!matchId || paiement.type === 'envoi' || paiement.type === 'ok') return
    setPaiement({ type: 'envoi' })
    try {
      // Aucun corps, donc aucun montant : le serveur connaît le prix.
      const resultat =
        mode === 'online'
          ? await payerEnLigne(matchId)
          : await api.payment.POST('/api/v1/payments/{matchId}/on-site', { params: { path: { matchId } } })
      // Redirection vers la page Stripe : on reste « en cours » jusqu'au départ de la page.
      if ('redirige' in resultat && resultat.redirige) return
      const { data, response } = resultat
      if (data) {
        setPaiement({ type: 'ok', mode })
        if (animationsPermises()) setFete(true)
      }
      // Le paiement est créé par payment-service à la réception de match.created : quelques secondes d'attente.
      else if (response.status === 404) setPaiement({ type: 'pas-pret' })
      else setPaiement({ type: 'erreur', message: messagePaiement(response.status) })
    } catch {
      setPaiement({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  const titre = terrain ?? null
  const enCoursPaiement = paiement.type === 'envoi'
  const base = courant?.total
    ? { ...courant.total, amount: courant.total.amount - (courant.supplement?.amount ?? 0) }
    : null

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      {fete && <FeteBut surFin={finirFete} />}
      <p className="mb-8">
        <Link to={`/terrains/${venueId}`} className="lien-secondaire">
          ← Créneaux
        </Link>
      </p>
      <EnTetePage
        surtitre={reserve ? 'Étape 4 · Règle ton match' : 'Étape 3 · Confirme ta réservation'}
        titre="Réserver"
        accroche={
          <>
            {titre?.name ?? 'Terrain'}
            {horaire?.start && horaire.end && (
              <>
                {' '}
                · {formatHeure(horaire.start)} – {formatHeure(horaire.end)}
              </>
            )}
          </>
        }
      />

      {terrain === null && (
        <div className="mt-8 flex flex-col items-start gap-4">
          <Alerte>Impossible de charger le terrain. Vérifie ta connexion.</Alerte>
          <button type="button" onClick={reessayer} className="lien-secondaire">
            Réessayer
          </button>
        </div>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_24rem] lg:items-start">
        <div>
          {titre && titre.equipment.length > 0 ? (
            <fieldset disabled={verrouille}>
              <legend className="mb-4 text-sm font-semibold tracking-[0.2em] text-citron uppercase">
                Équipements en option
              </legend>
              <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
                {titre.equipment.map((equipement) => {
                  const coche = choix.includes(equipement.id)
                  return (
                    <li key={equipement.id} className="flex min-h-16 items-center justify-between gap-4">
                      <label className="flex flex-1 cursor-pointer items-center gap-4 py-3 text-lg font-semibold text-papier">
                        <input
                          type="checkbox"
                          checked={coche}
                          onChange={() => basculer(equipement.id)}
                          className="size-5 accent-citron"
                        />
                        {equipement.name}
                      </label>
                      <span className={`tabular-nums ${coche ? 'text-citron' : 'text-sauge'}`}>
                        + {formatChiffre(equipement.supplement)} {equipement.supplement.currency}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </fieldset>
          ) : (
            titre && <p className="text-sauge">Ce terrain ne propose pas d’équipement en option.</p>
          )}
          {titre && (
            <ul className="mt-8 flex flex-col gap-2 text-sm text-sauge">
              <li>{titre.acceptsOnSitePayment ? '✓ Paiement sur place possible' : 'Paiement en ligne seulement'}</li>
              {titre.annulationGratuiteHeures !== undefined && (
                <li>Annulation gratuite jusqu’à {titre.annulationGratuiteHeures} h avant le match</li>
              )}
            </ul>
          )}
        </div>

        <aside aria-label="Ton billet" className="border border-sauge/20 bg-nuit-claire/80">
          <div className="border-b border-dashed border-sauge/30 p-6">
            <p className="text-xs tracking-[0.2em] text-sauge uppercase">Ton billet</p>
            <p className="mt-3 font-titre text-4xl font-extrabold text-papier tabular-nums">
              {horaire?.start ? formatHeure(horaire.start) : '—'}
            </p>
            {horaire?.start && <p className="mt-1 text-sm text-sauge first-letter:uppercase">{formatJour(horaire.start)}</p>}
          </div>
          <div className="flex flex-col gap-3 p-6" aria-live="polite">
            {titre && courant === null && <p className="text-sauge">Calcul du prix…</p>}
            {courant?.statut === 404 && <Alerte>Ce créneau n'existe plus.</Alerte>}
            {courant && courant.statut !== 404 && courant.total === null && (
              <>
                <Alerte>Impossible de calculer le prix. Vérifie ta connexion.</Alerte>
                <button type="button" onClick={reessayer} className="lien-secondaire self-start">
                  Réessayer
                </button>
              </>
            )}
            {courant?.total && base && (
              <>
                <p className="flex justify-between text-sm text-sauge">
                  <span>Créneau d’une heure</span>
                  <span className="tabular-nums">
                    {formatChiffre(base)} {base.currency}
                  </span>
                </p>
                {courant.supplement && courant.supplement.amount > 0 && (
                  <p className="flex justify-between text-sm text-sauge">
                    <span>Équipements</span>
                    <span className="tabular-nums">
                      + {formatChiffre(courant.supplement)} {courant.supplement.currency}
                    </span>
                  </p>
                )}
                <p className="mt-2 flex items-end justify-between border-t border-sauge/15 pt-4 text-papier">
                  <span className="text-sm tracking-widest uppercase">Total</span>
                  <strong className="font-titre text-3xl font-extrabold tabular-nums">{formatMontant(courant.total)}</strong>
                </p>
                <p className="text-xs text-sauge">Prix calculé par le serveur au moment de la réservation.</p>
              </>
            )}
            {envoi.type === 'erreur' && <Alerte>{envoi.message}</Alerte>}
            {!reserve && (
              <button
                type="button"
                disabled={verrouille || !courant?.total}
                onClick={reserver}
                className="bouton-principal mt-4 w-full disabled:opacity-50"
              >
                {envoi.type === 'envoi' ? 'Réservation…' : 'Réserver ce créneau'}
              </button>
            )}
          </div>
        </aside>
      </div>

      {reserve && titre && (
        <section aria-labelledby="titre-paiement" className="mt-14 border-t border-sauge/15 pt-10">
          <h2 id="titre-paiement" className="text-3xl font-extrabold tracking-tight text-papier uppercase">
            Ton match
          </h2>
          <p role="status" className="mt-3 text-lg text-sauge">
            {paiement.type === 'ok'
              ? paiement.mode === 'online'
                ? 'Paiement effectué : ton match est confirmé.'
                : 'Paiement sur place choisi : tu régleras au terrain, le gérant confirmera l’encaissement.'
              : 'Créneau réservé : match créé, en attente de paiement.'}
          </p>

          {paiement.type !== 'ok' && (
            <div className="mt-8 grid gap-px border border-sauge/15 bg-sauge/15 sm:grid-cols-2">
              <div className="flex flex-col gap-4 bg-nuit p-6">
                <p className="text-sm text-sauge">Le match est confirmé tout de suite.</p>
                <button
                  type="button"
                  disabled={enCoursPaiement}
                  onClick={() => payer('online')}
                  className="bouton-principal self-start disabled:opacity-50"
                >
                  Payer en ligne
                </button>
              </div>
              {titre.acceptsOnSitePayment && (
                <div className="flex flex-col gap-4 bg-nuit p-6">
                  <p className="text-sm text-sauge">Tu règles au terrain ; le gérant confirme l’encaissement.</p>
                  <button
                    type="button"
                    disabled={enCoursPaiement}
                    onClick={() => payer('on-site')}
                    className="bouton-contour self-start disabled:opacity-50"
                  >
                    Payer sur place
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="mt-4" aria-live="polite">
            {paiement.type === 'pas-pret' && (
              <p className="text-sauge">Le paiement se prépare encore. Réessaie dans quelques secondes.</p>
            )}
            {paiement.type === 'erreur' && <Alerte>{paiement.message}</Alerte>}
          </div>
          <p className="mt-8 flex flex-wrap gap-8">
            {/* SCRUM-154 : la page du match (amis, places ouvertes, demandes, annulation) */}
            <Link to={`/matchs/${matchId}`} className="lien-secondaire">
              Voir mon match →
            </Link>
            {paiement.type === 'ok' && (
              <Link to="/terrains" className="lien-secondaire">
                Réserver un autre créneau
              </Link>
            )}
          </p>
        </section>
      )}
    </main>
  )
}
