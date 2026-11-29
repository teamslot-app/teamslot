import { Fragment, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

/**
 * Petits morceaux de l'accueil, inspirés des animations du template Ordin (Hyperiux) mais écrits pour TeamSlot :
 * titres révélés mot par mot, étiquettes numérotées, bandeau qui ralentit au survol, fil de match qui s'écrit,
 * onglets. Aucun attribut style (CSP) : les animations passent par des classes et des variables CSS.
 */

/** Découpe un texte en mots animés un par un ; le texte lu (textContent, lecteurs d'écran) ne change pas. */
export function Mots({ texte }: { texte: string }) {
  return texte.split(' ').map((mot, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="mot-titre">{mot}</span>
    </Fragment>
  ))
}

/** Étiquette de section numérotée : « 01 — Avant / avec TeamSlot ». */
export function Etiquette({ numero, children }: { numero?: string; children: ReactNode }) {
  return (
    <p className="etiquette">
      {numero && (
        <span aria-hidden="true" className="etiquette-numero">
          {numero}
        </span>
      )}
      {children}
    </p>
  )
}

/** Titre de section : une ligne droite, puis des mots en italique citron, révélés au défilement. */
export function TitreSection({ id, debut, accent }: { id: string; debut: string; accent: string }) {
  return (
    <h2
      id={id}
      className="titre-revele text-[clamp(2.3rem,4.6vw,4.25rem)] leading-[0.98] font-semibold tracking-[-0.05em] text-papier"
    >
      <Mots texte={debut} /> <br className="hidden sm:block" />
      <em className="text-citron">
        <Mots texte={accent} />
      </em>
    </h2>
  )
}

export type Onglet = {
  id: string
  numero: string
  titre: string
  texte: string
  apercu: ReactNode
}

/**
 * Onglets accessibles (motif WAI-ARIA « Tabs ») : flèches gauche/droite, Début, Fin ; un seul onglet dans
 * l'ordre de tabulation. Pas de défilement automatique : c'est la personne qui choisit.
 */
export function Onglets({ onglets, libelle }: { onglets: Onglet[]; libelle: string }) {
  const [actif, setActif] = useState(0)
  const boutons = useRef<(HTMLButtonElement | null)[]>([])
  const base = useId()

  function clavier(e: KeyboardEvent<HTMLDivElement>) {
    const dernier = onglets.length - 1
    const cible =
      e.key === 'ArrowRight'
        ? actif === dernier
          ? 0
          : actif + 1
        : e.key === 'ArrowLeft'
          ? actif === 0
            ? dernier
            : actif - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? dernier
              : null
    if (cible === null) return
    e.preventDefault()
    setActif(cible)
    boutons.current[cible]?.focus()
  }

  return (
    <div className="onglets">
      <div role="tablist" aria-label={libelle} className="onglets-liste" onKeyDown={clavier}>
        {onglets.map((o, i) => (
          <button
            key={o.id}
            ref={(b) => {
              boutons.current[i] = b
            }}
            type="button"
            role="tab"
            id={`${base}-onglet-${o.id}`}
            aria-selected={i === actif}
            aria-controls={`${base}-panneau-${o.id}`}
            tabIndex={i === actif ? 0 : -1}
            className="onglet"
            onClick={() => setActif(i)}
          >
            <span aria-hidden="true">{o.numero}</span>
            {o.titre}
          </button>
        ))}
      </div>
      {onglets.map((o, i) => (
        <div
          key={o.id}
          role="tabpanel"
          id={`${base}-panneau-${o.id}`}
          aria-labelledby={`${base}-onglet-${o.id}`}
          hidden={i !== actif}
          tabIndex={0}
          className="onglet-panneau"
        >
          <div>
            <p className="onglet-numero" aria-hidden="true">
              {o.numero}
            </p>
            <h3 className="font-titre text-3xl font-semibold text-papier">{o.titre}</h3>
            <p className="mt-3 max-w-sm leading-relaxed text-sauge">{o.texte}</p>
          </div>
          <div className="onglet-apercu">{o.apercu}</div>
        </div>
      ))}
    </div>
  )
}
