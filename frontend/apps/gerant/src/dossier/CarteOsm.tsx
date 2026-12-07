import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { arrondi, CENTRE_MAROC, TUILE, versPixel, versPoint, ZOOM_MAX, ZOOM_MIN, type Point } from './projection'

/**
 * SCRUM-146 — carte OpenStreetMap SANS bibliothèque : 5 × 3 tuiles de 256 px autour du centre, déplacées par des
 * variables CSS posées depuis une ref (pas d'attribut style : la CSP l'interdit). Un clic place le terrain.
 *
 * Seule exception à « rien d'un autre site » dans apps/gerant (décision d'Aya, 7/12) :
 *  - les tuiles viennent de tile.openstreetmap.org, autorisé dans img-src de la CSP de apps/gerant uniquement ;
 *  - crossOrigin="anonymous" : OSM répond avec Access-Control-Allow-Origin, ce que COEP require-corp exige ;
 *  - referrerPolicy="strict-origin" sur les tuiles SEULEMENT : la règle d'usage d'OSM demande un Referer, et
 *    l'origine suffit (jamais le chemin). Le reste de l'application garde Referrer-Policy: no-referrer ;
 *  - attribution « © les contributeurs d'OpenStreetMap » obligatoire (licence ODbL), toujours visible.
 * La carte est une aide : les champs latitude / longitude restent la saisie accessible au clavier.
 */
const COLONNES = 5
const LIGNES = 3
const PAS = TUILE / 2

type Props = { point: Point | null; onChoisir: (point: Point) => void }

export default function CarteOsm({ point, onChoisir }: Props) {
  const [centre, setCentre] = useState<Point>(() => point ?? CENTRE_MAROC)
  const [zoom, setZoom] = useState(() => (point ? 16 : 6))
  const [taille, setTaille] = useState({ largeur: 0, hauteur: 0 })
  const cadre = useRef<HTMLDivElement>(null)
  const grille = useRef<HTMLDivElement>(null)

  const p = versPixel(centre, zoom)
  const colonne0 = Math.floor(p.x / TUILE) - Math.floor(COLONNES / 2)
  const ligne0 = Math.floor(p.y / TUILE) - Math.floor(LIGNES / 2)
  const nbTuiles = 2 ** zoom
  const tuiles = Array.from({ length: COLONNES * LIGNES }, (_, i) => {
    const x = (((colonne0 + (i % COLONNES)) % nbTuiles) + nbTuiles) % nbTuiles
    const y = ligne0 + Math.floor(i / COLONNES)
    return { cle: `${zoom}-${colonne0 + (i % COLONNES)}-${y}`, x, y, existe: y >= 0 && y < nbTuiles }
  })
  const marqueur = point ? versPixel(point, zoom) : null

  // Mesure du cadre (et de ses changements de taille : rotation du téléphone)
  useLayoutEffect(() => {
    const el = cadre.current
    if (!el) return
    const mesurer = () => setTaille({ largeur: el.clientWidth, hauteur: el.clientHeight })
    mesurer()
    if (typeof ResizeObserver === 'undefined') return
    const observateur = new ResizeObserver(mesurer)
    observateur.observe(el)
    return () => observateur.disconnect()
  }, [])

  // Position de la grille et du marqueur : variables CSS (voir .carte-grille et .carte-marqueur dans index.css)
  useLayoutEffect(() => {
    const el = grille.current
    if (!el) return
    el.style.setProperty('--decalage-x', `${taille.largeur / 2 - (p.x - colonne0 * TUILE)}px`)
    el.style.setProperty('--decalage-y', `${taille.hauteur / 2 - (p.y - ligne0 * TUILE)}px`)
    if (marqueur) {
      el.style.setProperty('--marqueur-x', `${marqueur.x - colonne0 * TUILE}px`)
      el.style.setProperty('--marqueur-y', `${marqueur.y - ligne0 * TUILE}px`)
    }
  }, [taille, p.x, p.y, colonne0, ligne0, marqueur])

  function placer(evenement: MouseEvent<HTMLDivElement>) {
    const cadreGrille = evenement.currentTarget.getBoundingClientRect()
    const pixel = {
      x: colonne0 * TUILE + (evenement.clientX - cadreGrille.left),
      y: ligne0 * TUILE + (evenement.clientY - cadreGrille.top),
    }
    const choisi = versPoint(pixel, zoom)
    onChoisir({ latitude: arrondi(choisi.latitude), longitude: arrondi(choisi.longitude) })
  }

  const deplacer = (dx: number, dy: number) => setCentre(versPoint({ x: p.x + dx, y: p.y + dy }, zoom))
  const zoomer = (pas: number) => setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z + pas)))

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={cadre}
        className="relative h-72 overflow-hidden rounded-[3px] border border-sauge/35 bg-gazon sm:h-80"
      >
        <div ref={grille} className="carte-grille" onClick={placer} data-testid="carte-grille">
          {tuiles.map((t) =>
            t.existe ? (
              <img
                key={t.cle}
                src={`https://tile.openstreetmap.org/${zoom}/${t.x}/${t.y}.png`}
                alt=""
                width={TUILE}
                height={TUILE}
                crossOrigin="anonymous"
                referrerPolicy="strict-origin"
                loading="lazy"
                decoding="async"
                draggable={false}
              />
            ) : (
              <div key={t.cle} />
            ),
          )}
          {marqueur && (
            <svg aria-hidden="true" viewBox="0 0 24 32" className="carte-marqueur size-8 fill-rouge stroke-rose-pale">
              <path strokeWidth="2" d="M12 31s10-10.3 10-18A10 10 0 0 0 2 13c0 7.7 10 18 10 18Z" />
              <circle cx="12" cy="13" r="3.5" className="fill-rose-pale stroke-none" />
            </svg>
          )}
        </div>
        <div className="absolute top-2 right-2 flex flex-col gap-1">
          <BoutonCarte libelle="Zoomer" onClick={() => zoomer(1)} disabled={zoom >= ZOOM_MAX}>
            +
          </BoutonCarte>
          <BoutonCarte libelle="Dézoomer" onClick={() => zoomer(-1)} disabled={zoom <= ZOOM_MIN}>
            −
          </BoutonCarte>
        </div>
        <div className="absolute bottom-2 left-2 grid grid-cols-3 gap-1">
          <span />
          <BoutonCarte libelle="Déplacer vers le nord" onClick={() => deplacer(0, -PAS)}>
            ↑
          </BoutonCarte>
          <span />
          <BoutonCarte libelle="Déplacer vers l'ouest" onClick={() => deplacer(-PAS, 0)}>
            ←
          </BoutonCarte>
          <BoutonCarte libelle="Déplacer vers le sud" onClick={() => deplacer(0, PAS)}>
            ↓
          </BoutonCarte>
          <BoutonCarte libelle="Déplacer vers l'est" onClick={() => deplacer(PAS, 0)}>
            →
          </BoutonCarte>
        </div>
        <p className="absolute right-0 bottom-0 bg-maillot/85 px-2 py-0.5 text-xs text-sauge">
          ©{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-creme"
          >
            les contributeurs d'OpenStreetMap
          </a>
        </p>
      </div>
      {point && (
        <button
          type="button"
          onClick={() => {
            setCentre(point)
            setZoom(16)
          }}
          className="lien-brassard self-start"
        >
          Recentrer sur mon terrain
        </button>
      )}
    </div>
  )
}

function BoutonCarte({
  libelle,
  children,
  onClick,
  disabled,
}: {
  libelle: string
  children: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={libelle}
      title={libelle}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 items-center justify-center rounded-[3px] bg-maillot/90 text-lg font-bold text-creme hover:bg-gazon-tonte disabled:opacity-50"
    >
      {children}
    </button>
  )
}
