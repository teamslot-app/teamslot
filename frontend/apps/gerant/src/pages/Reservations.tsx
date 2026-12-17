import { useCallback, useEffect, useState } from 'react'
import { Cadre, ChoixJour } from '../espace/Cadre'
import { espaceApi, messageRefus, type Reservation } from '../espace/appels'
import { aujourdhuiAuMaroc, heureLocale, jourLisible } from '../espace/heure'
import Alerte from '@teamslot/ui/ui/Alerte'
import { animationsPermises } from '@teamslot/ui/ui/compteur'
import { Chiffre } from '@teamslot/ui/ui/EnTetePage'
import FeteBut from '@teamslot/ui/ui/FeteBut'
import Info from '@teamslot/ui/ui/Info'

/** SCRUM-141 — « Réservations » : les matchs d'une journée sur mon terrain, et l'encaissement sur place. */
export default function Reservations() {
  return (
    <Cadre
      surtitre="Ton terrain, jour par jour"
      titre="Réservations"
      accroche="Les matchs réservés sur ton terrain. Quand un groupe paie sur place, confirme l’encaissement ici."
    >
      {(venueId) => <ListeReservations venueId={venueId} />}
    </Cadre>
  )
}

type Liste = { etat: 'chargement' } | { etat: 'erreur'; message: string } | { etat: 'pret'; reservations: Reservation[] }

function ListeReservations({ venueId }: { venueId: string }) {
  const [jour, setJour] = useState(() => aujourdhuiAuMaroc())
  const [liste, setListe] = useState<Liste>({ etat: 'chargement' })

  useEffect(() => {
    let actif = true
    espaceApi.reservations(venueId, jour).then((r) => {
      if (!actif) return
      setListe(r.ok ? { etat: 'pret', reservations: r.data } : { etat: 'erreur', message: messageRefus(r.refus) })
    })
    return () => {
      actif = false
    }
  }, [venueId, jour])

  const changerJour = useCallback((nouveau: string) => {
    setJour(nouveau)
    setListe({ etat: 'chargement' })
  }, [])

  const actives = liste.etat === 'pret' ? liste.reservations.filter((r) => r.status === 'RESERVED') : []

  return (
    <div className="flex flex-col gap-10">
      <ChoixJour jour={jour} onChange={changerJour} libelle="Jour des réservations" />
      <section aria-labelledby="titre-jour" className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="titre-jour" className="text-xl font-bold text-papier">
            Le {jourLisible(jour)}
          </h2>
          {liste.etat === 'pret' && (
            <Chiffre valeur={String(actives.length)} legende={actives.length > 1 ? 'matchs réservés' : 'match réservé'} />
          )}
        </div>
        {liste.etat === 'chargement' && <p className="text-sauge">Chargement…</p>}
        {liste.etat === 'erreur' && <Alerte>{liste.message}</Alerte>}
        {liste.etat === 'pret' && actives.length === 0 && <p className="text-sauge">Aucune réservation ce jour-là.</p>}
        {actives.length > 0 && (
          <ul className="flex flex-col gap-1">
            {actives.map((r) => (
              <LigneReservation key={r.slotId} reservation={r} />
            ))}
          </ul>
        )}
        <p className="max-w-xl text-sm text-sauge">
          Pour protéger les joueurs, la liste ne montre aucune donnée personnelle : seulement les heures réservées.
        </p>
      </section>
    </div>
  )
}

type Encaissement =
  | { etat: 'repos' }
  | { etat: 'confirmation' }
  | { etat: 'envoi' }
  | { etat: 'fait' }
  | { etat: 'refus'; message: string }

function LigneReservation({ reservation }: { reservation: Reservation }) {
  const [encaissement, setEncaissement] = useState<Encaissement>({ etat: 'repos' })
  const [fete, setFete] = useState(false)
  const finirFete = useCallback(() => setFete(false), [])
  const horaire = `${heureLocale(reservation.startsAt)} – ${heureLocale(reservation.endsAt)}`

  async function confirmer() {
    setEncaissement({ etat: 'envoi' })
    const r = await espaceApi.confirmerEncaissement(reservation.matchId)
    if (r.ok) {
      setEncaissement({ etat: 'fait' })
      if (animationsPermises()) setFete(true)
      return
    }
    const { status, type } = r.refus
    if (status === 409 && type === 'payment-not-on-site-accepted')
      return setEncaissement({
        etat: 'refus',
        message: 'Rien à encaisser : ce match est déjà encaissé, payé en ligne, ou le groupe n’a pas choisi de payer sur place.',
      })
    if (status === 404)
      return setEncaissement({ etat: 'refus', message: 'Aucun paiement n’existe encore pour ce match.' })
    setEncaissement({ etat: 'refus', message: messageRefus(r.refus) })
  }

  return (
    <li
      className={`flex flex-col gap-4 border-l-4 bg-nuit-claire/80 px-5 py-5 sm:flex-row sm:items-center sm:justify-between ${
        encaissement.etat === 'fait' ? 'border-citron' : 'border-sauge/25'
      }`}
    >
      {fete && <FeteBut surFin={finirFete} />}
      <div className="flex flex-col gap-1">
        <span className="font-titre text-3xl font-extrabold text-papier tabular-nums">{horaire}</span>
        <span className="text-xs tracking-widest text-sauge uppercase">
          {encaissement.etat === 'fait' ? 'Encaissé sur place' : 'Réservé'}
        </span>
      </div>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        {encaissement.etat === 'repos' && (
          <button
            type="button"
            onClick={() => setEncaissement({ etat: 'confirmation' })}
            className="lien-brassard"
          >
            Le groupe a payé sur place
          </button>
        )}
        {(encaissement.etat === 'confirmation' || encaissement.etat === 'envoi') && (
          <div role="group" aria-label={`Confirmer l’encaissement de ${horaire}`} className="flex flex-wrap items-center gap-4">
            <span className="text-sm text-sauge">Tu confirmes avoir reçu le paiement ?</span>
            <button
              type="button"
              onClick={confirmer}
              disabled={encaissement.etat === 'envoi'}
              className="brassard disabled:opacity-60"
            >
              {encaissement.etat === 'envoi' ? 'Envoi…' : 'Oui, confirmer l’encaissement'}
            </button>
            <button
              type="button"
              onClick={() => setEncaissement({ etat: 'repos' })}
              disabled={encaissement.etat === 'envoi'}
              className="lien-brassard"
            >
              Annuler
            </button>
          </div>
        )}
        {encaissement.etat === 'fait' && <Info>Encaissement confirmé.</Info>}
        {encaissement.etat === 'refus' && <Alerte>{encaissement.message}</Alerte>}
      </div>
    </li>
  )
}
