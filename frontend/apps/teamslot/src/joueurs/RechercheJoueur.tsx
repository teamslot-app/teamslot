import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { api } from '@teamslot/ui/api'
import { CLASSE_SAISIE } from '@teamslot/ui/ui/Champ'
import Avatar from './Avatar'
import type { Joueur } from './resumes'

const LETTRES_MIN = 2
const PAUSE_MS = 250

type Props = {
  libelle: string
  aide?: ReactNode
  /** Joueurs à ne pas proposer (déjà dans le match, par exemple). */
  exclus?: string[]
  choix: Joueur | null
  surChoix: (joueur: Joueur | null) => void
}

type Etat = { texte: string; joueurs: Joueur[] | null; message: string }

/**
 * Trouver un joueur inscrit par les premières lettres de son surnom : « la » propose Laila. On ne peut valider qu'un
 * joueur de la liste, donc un vrai compte TeamSlot. Liste déroulante accessible (rôle combobox) : flèches, Entrée,
 * Échap. Le serveur limite les recherches : on attend une courte pause dans la saisie avant d'appeler.
 */
export default function RechercheJoueur({ libelle, aide, exclus = [], choix, surChoix }: Props) {
  const id = useId()
  const [texte, setTexte] = useState('')
  const [etat, setEtat] = useState<Etat>({ texte: '', joueurs: null, message: '' })
  const [actif, setActif] = useState(0)
  const [ferme, setFerme] = useState(false)
  const propre = texte.trim()

  useEffect(() => {
    if (propre.length < LETTRES_MIN) return
    let annule = false
    const minuterie = setTimeout(() => {
      api.identity
        .GET('/api/v1/users', { params: { query: { displayName: propre } } })
        .then(({ data, response }) => {
          if (annule) return
          setActif(0)
          setEtat({
            texte: propre,
            joueurs: data ?? null,
            message: data
              ? ''
              : response.status === 429
                ? 'Trop de recherches, attends une minute.'
                : 'Recherche impossible pour le moment.',
          })
        })
        .catch(() => {
          if (!annule) setEtat({ texte: propre, joueurs: null, message: 'Recherche impossible pour le moment.' })
        })
    }, PAUSE_MS)
    return () => {
      annule = true
      clearTimeout(minuterie)
    }
  }, [propre])

  if (choix)
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-papier">{libelle}</span>
        <div className="flex min-h-12 flex-wrap items-center gap-3">
          <Avatar id={choix.id} nom={choix.displayName} aUnePhoto={choix.hasPhoto} />
          <span className="font-semibold text-papier">{choix.displayName}</span>
          <button
            type="button"
            className="lien-secondaire"
            onClick={() => {
              surChoix(null)
              setTexte('')
            }}
          >
            Choisir quelqu’un d’autre
          </button>
        </div>
      </div>
    )

  const aJour = propre.length >= LETTRES_MIN && etat.texte === propre
  const joueurs = aJour ? (etat.joueurs ?? []).filter((j) => !exclus.includes(j.id)) : []
  const ouvert = joueurs.length > 0 && !ferme
  const message = !aJour
    ? ''
    : etat.message ||
      (joueurs.length > 0
        ? ''
        : etat.joueurs && etat.joueurs.length > 0
          ? 'Ce joueur est déjà là.'
          : 'Aucun joueur inscrit sur TeamSlot ne commence par ces lettres.')

  function choisir(j: Joueur) {
    surChoix(j)
    setTexte('')
  }

  function clavier(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault() // un texte libre n'est jamais envoyé
      if (ouvert) choisir(joueurs[actif])
    } else if (ouvert && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setActif((n) => (n + (e.key === 'ArrowDown' ? 1 : joueurs.length - 1)) % joueurs.length)
    } else if (e.key === 'Escape') setFerme(true)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-papier">
        {libelle}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={ouvert}
          aria-controls={`${id}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={ouvert ? `${id}-${actif}` : undefined}
          aria-describedby={`${id}-aide`}
          autoComplete="off"
          maxLength={40}
          value={texte}
          onKeyDown={clavier}
          onChange={(e) => {
            setTexte(e.target.value)
            setFerme(false)
          }}
          className={`${CLASSE_SAISIE} w-full border-sauge/35 hover:border-sauge/60`}
        />
        {ouvert && (
          <ul
            id={`${id}-liste`}
            role="listbox"
            aria-label="Joueurs trouvés"
            className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-auto border border-sauge/35 bg-nuit-claire"
          >
            {joueurs.map((j, i) => (
              <li
                key={j.id}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === actif}
                onMouseEnter={() => setActif(i)}
                onMouseDown={(e) => e.preventDefault()} // garde le focus dans le champ
                onClick={() => choisir(j)}
                className={`flex min-h-14 cursor-pointer items-center gap-3 px-4 py-2 text-papier ${i === actif ? 'bg-gazon' : ''}`}
              >
                <Avatar id={j.id} nom={j.displayName} aUnePhoto={j.hasPhoto} />
                {j.displayName}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p id={`${id}-aide`} className="text-sm text-sauge">
        {aide ?? 'Tape les 2 premières lettres de son surnom.'}
      </p>
      <p role="status" className="text-sm text-papier">
        {message}
      </p>
    </div>
  )
}
