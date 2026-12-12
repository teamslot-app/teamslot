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
import Alerte from '../ui/Alerte'
import Info from '../ui/Info'

const HEURES = Array.from({ length: DERNIERE_HEURE - PREMIERE_HEURE + 1 }, (_, i) => PREMIERE_HEURE + i)
const deuxChiffres = (h: number) => String(h).padStart(2, '0')

/** SCRUM-141 — « Mes créneaux » : publier les créneaux d'1 h d'une journée (POST /venues/{id}/slots). */
export default function Creneaux() {
  return <Cadre titre="Mes créneaux">{(venueId) => <PublierCreneaux venueId={venueId} />}</Cadre>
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
    <div className="flex flex-col gap-8">
      <ChoixJour jour={jour} onChange={changerJour} />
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
            <ul className="flex flex-wrap gap-2">
              {liste.creneaux.map((c) => (
                <li key={c.id} className="rounded-[3px] border border-sauge/30 px-3 py-1.5 text-sm text-sauge">
                  {heureLocale(c.start)} – {heureLocale(c.end)} · {c.available ? 'libre' : 'réservé'}
                </li>
              ))}
            </ul>
          ))}
      </section>

      <fieldset className="flex flex-col gap-3" disabled={liste.etat !== 'pret' || enCours}>
        <legend className="text-xl font-bold text-papier">Ajouter des créneaux d’1 h</legend>
        <p className="text-sm text-sauge">Heures du Maroc. Les heures passées et déjà publiées ne sont pas proposées.</p>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {HEURES.map((h) => {
            const indisponible = existantes.has(h) || passee(h)
            return (
              <label
                key={h}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-[3px] border px-2 text-sm ${
                  indisponible
                    ? 'border-sauge/15 text-sauge/40'
                    : choisies.includes(h)
                      ? 'border-papier bg-gazon-tonte font-semibold text-papier'
                      : 'border-sauge/35 text-sauge hover:border-papier'
                }`}
              >
                <input
                  type="checkbox"
                  checked={choisies.includes(h)}
                  disabled={indisponible}
                  onChange={() => basculer(h)}
                  className="size-4 accent-citron"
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
