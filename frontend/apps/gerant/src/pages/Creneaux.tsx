import { useCallback, useEffect, useState } from 'react'
import { Cadre, ChoixJour } from '../espace/Cadre'
import { espaceApi, messageRefus, type Creneau } from '../espace/appels'
import {
  aujourdhuiAuMaroc,
  DERNIERE_HEURE,
  heureDuJour,
  heureLocale,
  heureLocaleVersUtc,
  jourLisible,
  PREMIERE_HEURE,
} from '../espace/heure'
import Alerte from '@teamslot/ui/ui/Alerte'
import { Chiffre } from '@teamslot/ui/ui/EnTetePage'
import Info from '@teamslot/ui/ui/Info'

const HEURES = Array.from({ length: DERNIERE_HEURE - PREMIERE_HEURE + 1 }, (_, i) => PREMIERE_HEURE + i)
const deuxChiffres = (h: number) => String(h).padStart(2, '0')

/** SCRUM-141 — « Mes créneaux » : publier les créneaux d'1 h d'une journée (POST /venues/{id}/slots). */
export default function Creneaux() {
  return (
    <Cadre
      surtitre="Ton planning"
      titre="Mes créneaux"
      accroche="Choisis un jour, puis les heures où ton terrain est libre. Les joueurs les réservent par heure."
      chiffres={() => (
        <>
          <Chiffre valeur={String(HEURES.length)} legende="heures proposées" />
          <Chiffre valeur="1" legende="heure par créneau" />
        </>
      )}
    >
      {(venueId) => <PublierCreneaux venueId={venueId} />}
    </Cadre>
  )
}

type Liste = { etat: 'chargement' } | { etat: 'erreur'; message: string } | { etat: 'pret'; creneaux: Creneau[] }

function PublierCreneaux({ venueId }: { venueId: string }) {
  const [jour, setJour] = useState(() => aujourdhuiAuMaroc())
  const [liste, setListe] = useState<Liste>({ etat: 'chargement' })
  const [choisies, setChoisies] = useState<number[]>([])
  const [erreur, setErreur] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [version, setVersion] = useState(0)
  // Heure de référence pour griser les heures passées : relue à chaque changement de jour et après une publication
  const [maintenant, setMaintenant] = useState(() => Date.now())

  useEffect(() => {
    let actif = true
    espaceApi.creneaux(venueId, jour).then((r) => {
      if (!actif) return
      setListe(r.ok ? { etat: 'pret', creneaux: r.data } : { etat: 'erreur', message: messageRefus(r.refus) })
    })
    return () => {
      actif = false
    }
  }, [venueId, jour, version])

  const changerJour = useCallback((nouveau: string) => {
    setJour(nouveau)
    setMaintenant(Date.now())
    setListe({ etat: 'chargement' })
    setChoisies([])
    setErreur(null)
    setInfo(null)
  }, [])

  const existantes = new Set(liste.etat === 'pret' ? liste.creneaux.map((c) => heureDuJour(c.start)) : [])
  const passee = (h: number) => new Date(heureLocaleVersUtc(jour, h)).getTime() <= maintenant
  const basculer = (h: number) => setChoisies((c) => (c.includes(h) ? c.filter((x) => x !== h) : [...c, h]))

  async function publier() {
    setErreur(null)
    setInfo(null)
    if (choisies.length === 0) return setErreur('Choisis au moins une heure.')
    setEnCours(true)
    const starts = [...choisies].sort((a, b) => a - b).map((h) => heureLocaleVersUtc(jour, h))
    const r = await espaceApi.publierCreneaux(venueId, starts)
    setEnCours(false)
    if (!r.ok) {
      if (r.refus.status === 409)
        return setErreur('Un de ces créneaux chevauche un créneau déjà publié. Recharge la journée et choisis d’autres heures.')
      return setErreur(messageRefus(r.refus))
    }
    setInfo(`${r.data.length} créneau${r.data.length > 1 ? 'x' : ''} publié${r.data.length > 1 ? 's' : ''}.`)
    setChoisies([])
    setMaintenant(Date.now())
    setListe({ etat: 'chargement' })
    setVersion((v) => v + 1)
  }

  return (
    <div className="flex flex-col gap-10">
      <ChoixJour jour={jour} onChange={changerJour} libelle="Jour des créneaux" />
      <section aria-labelledby="titre-publies" className="flex flex-col gap-3">
        <h2 id="titre-publies" className="text-xl font-bold text-papier">
          Déjà publiés le {jourLisible(jour)}
        </h2>
        {liste.etat === 'chargement' && <p className="text-sauge">Chargement…</p>}
        {liste.etat === 'erreur' && <Alerte>{liste.message}</Alerte>}
        {liste.etat === 'pret' &&
          (liste.creneaux.length === 0 ? (
            <p className="text-sauge">Aucun créneau publié ce jour-là.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-1 sm:grid-cols-3 lg:grid-cols-5">
              {liste.creneaux.map((c) => (
                <li
                  key={c.id}
                  className={`flex items-center gap-2 border-b-2 bg-nuit-claire px-3 py-3 ${
                    c.available ? 'border-sauge/30' : 'border-citron'
                  }`}
                >
                  <span aria-hidden="true" className={`size-2 shrink-0 ${c.available ? 'bg-sauge/50' : 'bg-citron'}`} />
                  <span className={`text-sm whitespace-nowrap tabular-nums ${c.available ? 'text-sauge' : 'text-papier'}`}>
                    {`${heureLocale(c.start)} – ${heureLocale(c.end)} · ${c.available ? 'libre' : 'réservé'}`}
                  </span>
                </li>
              ))}
            </ul>
          ))}
      </section>

      <fieldset className="flex flex-col gap-3" disabled={liste.etat !== 'pret' || enCours}>
        <legend className="text-xl font-bold text-papier">Ajouter des créneaux d’1 h</legend>
        <p className="text-sm text-sauge">
          Heures du Maroc. Les heures passées et déjà publiées sont barrées et ne peuvent pas être choisies.
        </p>
        <div className="mt-2 grid grid-cols-4 gap-1 sm:grid-cols-8">
          {HEURES.map((h) => {
            const indisponible = existantes.has(h) || passee(h)
            return (
              <label
                key={h}
                className={`flex min-h-16 cursor-pointer items-center justify-center border-b-2 px-2 font-titre text-xl font-extrabold tabular-nums transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-citron ${
                  indisponible
                    ? 'cursor-not-allowed border-transparent text-sauge/40 line-through'
                    : choisies.includes(h)
                      ? 'border-citron bg-nuit-claire text-citron'
                      : 'border-sauge/20 text-sauge hover:border-sauge/50 hover:text-papier'
                }`}
              >
                <input
                  type="checkbox"
                  checked={choisies.includes(h)}
                  disabled={indisponible}
                  onChange={() => basculer(h)}
                  className="sr-only"
                />
                {deuxChiffres(h)}:00
              </label>
            )
          })}
        </div>
      </fieldset>

      {erreur && <Alerte>{erreur}</Alerte>}
      {info && <Info>{info}</Info>}
      <button type="button" onClick={publier} disabled={enCours} className="brassard self-start disabled:opacity-60">
        {enCours
          ? 'Publication…'
          : choisies.length > 1
            ? `Publier ${choisies.length} créneaux`
            : 'Publier le créneau'}
      </button>
    </div>
  )
}
