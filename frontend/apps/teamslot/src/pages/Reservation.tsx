import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { api } from '../api'
import { formatHeure, formatMontant } from '../format'
import { trouverTerrain, type Montant, type Terrain } from '../terrains/donnees'
import Alerte from '../ui/Alerte'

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

/** SCRUM-153 : réserver un créneau puis choisir le paiement (logique de apps/web, habillage « Terrain de nuit »). */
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
      const { data, response } =
        mode === 'online'
          ? await api.payment.POST('/api/v1/payments/{matchId}/online', { params: { path: { matchId } } })
          : await api.payment.POST('/api/v1/payments/{matchId}/on-site', { params: { path: { matchId } } })
      if (data) setPaiement({ type: 'ok', mode })
      // Le paiement est créé par payment-service à la réception de match.created : quelques secondes d'attente.
      else if (response.status === 404) setPaiement({ type: 'pas-pret' })
      else setPaiement({ type: 'erreur', message: messagePaiement(response.status) })
    } catch {
      setPaiement({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  const titre = terrain ?? null
  const enCoursPaiement = paiement.type === 'envoi'

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
      <p>
        <Link to={`/terrains/${venueId}`} className="lien-secondaire">
          ← Créneaux
        </Link>
      </p>
      <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-papier">Réserver</h1>
      <p className="mt-3 text-lg text-sauge">
        {titre?.name ?? 'Terrain'}
        {horaire?.start && horaire.end && (
          <>
            {' '}
            · {formatHeure(horaire.start)} – {formatHeure(horaire.end)}
          </>
        )}
      </p>

      {terrain === null && (
        <div className="mt-8 flex flex-col items-start gap-4">
          <Alerte>Impossible de charger le terrain. Vérifie ta connexion.</Alerte>
          <button type="button" onClick={reessayer} className="lien-secondaire">
            Réessayer
          </button>
        </div>
      )}

      {titre && titre.equipment.length > 0 && (
        <fieldset disabled={verrouille} className="mt-8 flex flex-col gap-3">
          <legend className="mb-3 font-semibold text-papier">Équipements en option</legend>
          {titre.equipment.map((equipement) => (
            <label key={equipement.id} className="flex min-h-11 items-center gap-3 text-papier">
              <input
                type="checkbox"
                checked={choix.includes(equipement.id)}
                onChange={() => basculer(equipement.id)}
                className="size-5 accent-citron"
              />
              {equipement.name}
            </label>
          ))}
        </fieldset>
      )}

      <div className="mt-8 flex flex-col items-start gap-3" aria-live="polite">
        {titre && courant === null && <p className="text-sauge">Calcul du prix…</p>}
        {courant?.statut === 404 && <Alerte>Ce créneau n'existe plus.</Alerte>}
        {courant && courant.statut !== 404 && courant.total === null && (
          <>
            <Alerte>Impossible de calculer le prix. Vérifie ta connexion.</Alerte>
            <button type="button" onClick={reessayer} className="lien-secondaire">
              Réessayer
            </button>
          </>
        )}
        {courant?.total && (
          <p className="text-papier">
            Prix : <strong className="text-2xl">{formatMontant(courant.total)}</strong>
            {courant.supplement && courant.supplement.amount > 0 && (
              <span className="ml-3 text-sauge">dont équipements : {formatMontant(courant.supplement)}</span>
            )}
          </p>
        )}
        {envoi.type === 'erreur' && <Alerte>{envoi.message}</Alerte>}
      </div>

      {!reserve && (
        <button
          type="button"
          disabled={verrouille || !courant?.total}
          onClick={reserver}
          className="bouton-principal mt-8 disabled:opacity-50"
        >
          {envoi.type === 'envoi' ? 'Réservation…' : 'Réserver ce créneau'}
        </button>
      )}

      {reserve && titre && (
        <section aria-labelledby="titre-paiement" className="mt-10 border-t border-sauge/15 pt-8">
          <h2 id="titre-paiement" className="text-2xl font-bold text-papier">
            Ton match
          </h2>
          <p role="status" className="mt-2 text-sauge">
            {paiement.type === 'ok'
              ? paiement.mode === 'online'
                ? 'Paiement effectué : ton match est confirmé.'
                : 'Paiement sur place choisi : tu régleras au terrain, le gérant confirmera l’encaissement.'
              : 'Créneau réservé : match créé, en attente de paiement.'}
          </p>

          {paiement.type !== 'ok' && (
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={enCoursPaiement}
                onClick={() => payer('online')}
                className="bouton-principal disabled:opacity-50"
              >
                Payer en ligne
              </button>
              {titre.acceptsOnSitePayment && (
                <button
                  type="button"
                  disabled={enCoursPaiement}
                  onClick={() => payer('on-site')}
                  className="lien-secondaire disabled:opacity-50"
                >
                  Payer sur place
                </button>
              )}
            </div>
          )}
          <div className="mt-4" aria-live="polite">
            {paiement.type === 'pas-pret' && (
              <p className="text-sauge">Le paiement se prépare encore. Réessaie dans quelques secondes.</p>
            )}
            {paiement.type === 'erreur' && <Alerte>{paiement.message}</Alerte>}
          </div>
          <p className="mt-6 flex flex-wrap gap-6">
            {/* SCRUM-154 : la page du match (amis, places ouvertes, demandes, annulation) */}
            <Link to={`/matchs/${matchId}`} className="lien-secondaire">
              Voir mon match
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
