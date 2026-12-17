import { useId } from 'react'
import { joursSuivants } from '../format'
import { CLASSE_SAISIE } from '@teamslot/ui/ui/Champ'

type Props = {
  /** Premier jour proposé (AAAA-MM-JJ) : aujourd'hui à Marrakech. */
  aujourdhui: string
  date: string
  surChoix: (date: string) => void
  /** Titre de la zone, lu par les lecteurs d'écran. */
  libelle: string
}

/**
 * Choix du jour, style « tableau d'affichage » : les 7 prochains jours en un clic (aria-pressed sur le jour choisi),
 * et le champ Date pour aller plus loin. Utilisé par Créneaux et Matchs ouverts.
 */
export default function BandeauJours({ aujourdhui, date, surChoix, libelle }: Props) {
  const idDate = useId()
  return (
    <section aria-label={libelle} className="mt-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {joursSuivants(aujourdhui, 7).map((j) => {
          const actif = j.date === date
          return (
            <button
              key={j.date}
              type="button"
              aria-pressed={actif}
              onClick={() => surChoix(j.date)}
              className={`flex min-h-16 min-w-16 flex-col items-center justify-center border-b-2 px-3 transition-colors ${
                actif
                  ? 'border-citron bg-nuit-claire text-citron'
                  : 'border-sauge/15 text-sauge hover:border-sauge/40 hover:text-papier'
              }`}
            >
              <span className="text-xs tracking-widest uppercase">{j.jour}</span>
              <span className="font-titre text-2xl font-extrabold tabular-nums">{j.numero}</span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={idDate} className="text-sm font-semibold text-papier">
          Date
        </label>
        <input
          id={idDate}
          type="date"
          value={date}
          min={aujourdhui}
          onChange={(e) => surChoix(e.target.value)}
          className={`${CLASSE_SAISIE} w-56 border-sauge/35 hover:border-sauge/60`}
        />
      </div>
    </section>
  )
}
