import { Suspense, lazy, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import '../accueil/accueil.css'
import { peutAfficher3D } from '../accueil/peutAfficher3D'
import Logo from '../ui/Logo'
import { useAimant } from '../ui/useAimant'

// three.js ne se télécharge QUE sur l'accueil, et seulement si le ballon 3D peut s'afficher
const BallonDefilement = lazy(() => import('../accueil/BallonDefilement'))

function Fleche() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="bouton-principal-fleche" strokeWidth="1.8">
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Horloge() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5 fill-none stroke-current" strokeWidth="1.8">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" strokeLinecap="round" />
    </svg>
  )
}

/** Ballon dessiné en CSS (maquette Figma) : remplace le ballon 3D sans WebGL ou avec « réduire les animations ». */
function BallonCss() {
  return (
    <div aria-hidden="true" className="ballon-css">
      <span className="pan p1" />
      <span className="pan p2" />
      <span className="pan p3" />
      <span className="pan p4" />
      <span className="pan p5" />
      <span className="reflet" />
    </div>
  )
}

/** Mini-terrain dessiné (vignette des cartes d'exemple) : aucune photo, donc aucune licence à vérifier. */
function MiniTerrain({ format }: { format: string }) {
  return (
    <span aria-hidden="true" className="mini-terrain">
      <span className="mini-terrain-format">{format}</span>
    </span>
  )
}

function Etape({ numero, titre, accent, children }: { numero: string; titre: string; accent: string; children: ReactNode }) {
  return (
    <div className="apparait max-w-md">
      <p className="etiquette">{numero}</p>
      <h2 className="text-[clamp(2.4rem,5vw,4.5rem)] leading-[0.98] font-semibold tracking-[-0.05em] text-papier">
        {titre}
        <br />
        <em className="text-citron">{accent}</em>
      </h2>
      <p className="mt-6 leading-relaxed text-sauge">{children}</p>
    </div>
  )
}

const EXEMPLES = [
  { ville: 'Casablanca', format: '5×5', creneaux: '18:00 · 19:00 · 21:00' },
  { ville: 'Rabat', format: '7×7', creneaux: '20:00 · 22:00' },
  { ville: 'Agadir', format: '5×5', creneaux: '19:00 · 20:00 · 23:00' },
]

/**
 * Page publique (maquette Figma « Terrain de nuit ») : une accroche, puis le parcours en trois étapes
 * (trouve, organise, paie) et un appel final. Le vrai ballon 3D suit le défilement ; sans WebGL ou avec
 * « réduire les animations », un ballon dessiné et fixe le remplace. Les cartes sont des exemples, signalés
 * comme tels : aucune donnée inventée n'est présentée comme réelle. Toutes les actions mènent à l'inscription
 * ou à la connexion : elles ne dépendent jamais du ballon (clavier, lecteur d'écran, mobile).
 */
export default function Accueil() {
  const [en3D] = useState(peutAfficher3D)
  const aimant = useAimant<HTMLAnchorElement>()

  return (
    <div className="accueil">
      {en3D && (
        <Suspense fallback={null}>
          <BallonDefilement />
        </Suspense>
      )}

      <header className="barre-flottante">
        <Logo />
        <nav aria-label="Sections de la page" className="hidden items-center gap-8 text-sm md:flex">
          <a href="#accueil" className="text-sauge hover:text-papier">
            Accueil
          </a>
          <a href="#comment" className="text-sauge hover:text-papier">
            Comment ça marche
          </a>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/connexion" className="lien-secondaire text-sm">
            Se connecter
          </Link>
          <Link to="/inscription" className="bouton-principal hidden min-h-11 text-sm sm:inline-flex">
            Créer mon compte
            <Fleche />
          </Link>
        </div>
      </header>

      <section id="accueil" className="hero">
        <div aria-hidden="true" className="hero-fond">
          <span className="hero-pelouse" />
          <span className="hero-ligne" />
          <span className="hero-rond" />
        </div>
        <div className="relative z-20 mx-[7vw] max-w-3xl pt-28 pb-24 md:mx-[8vw]">
          <p className="etiquette">Le football, sans les messages sans fin</p>
          <h1 className="text-[clamp(3rem,6.3vw,6rem)] leading-[0.93] font-semibold tracking-[-0.05em] text-papier">
            Réserve ton terrain.{' '}
            <br />
            <em className="text-citron">Organise ton match.</em>
          </h1>
          <p className="mt-7 max-w-md text-lg leading-relaxed text-sauge">
            De Tanger à Laâyoune, trouve un créneau près de chez toi, invite tes amis et complète ton équipe.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Link ref={aimant} to="/inscription" className="bouton-principal">
              Créer mon compte
              <Fleche />
            </Link>
            <Link to="/connexion" className="lien-secondaire">
              J'ai déjà un compte
            </Link>
          </div>
        </div>

        {!en3D && (
          <div className="hero-ballon">
            <BallonCss />
          </div>
        )}

        <aside aria-label="Exemple de réservation" className="carte-flottante">
          <MiniTerrain format="5×5" />
          <div className="flex min-w-36 flex-col">
            <small className="text-[0.6rem] tracking-widest text-citron uppercase">Exemple de réservation</small>
            <strong className="my-1 font-titre text-sm text-papier">Terrain de quartier</strong>
            <span className="flex items-center gap-1.5 text-xs text-sauge">
              <Horloge />
              20:00–21:00
            </span>
          </div>
          <div className="flex flex-col border-l border-papier/15 pl-3.5">
            <strong className="font-titre text-xl text-papier">150</strong>
            <span className="text-[0.6rem] text-sauge">MAD</span>
          </div>
        </aside>

        {en3D && (
          <p className="indice-defilement">
            Fais défiler pour suivre le ballon <i aria-hidden="true" />
          </p>
        )}
      </section>

      <section id="comment" aria-labelledby="titre-comment" className="etapes">
        <h2 id="titre-comment" className="sr-only">
          Comment ça marche
        </h2>

        <div className="etape-ligne">
          <Etape numero="01 — Trouve" titre="Le bon terrain." accent="Au bon moment.">
            Des terrains près de chez toi, partout au Maroc. Vois les créneaux libres et réserve sans appeler.
          </Etape>
          <ul aria-label="Exemples de terrains" className="pile-terrains apparait">
            {EXEMPLES.map((e) => (
              <li key={e.ville} className="carte-terrain">
                <MiniTerrain format={e.format} />
                <div className="flex flex-1 flex-col">
                  <small className="text-[0.6rem] tracking-widest text-citron uppercase">Exemple</small>
                  <strong className="my-1.5 font-titre text-papier">Terrain {e.format} · {e.ville}</strong>
                  <span className="text-xs text-sauge">Libre à {e.creneaux}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="etape-ligne etape-inversee">
          <Etape numero="02 — Organise" titre="Ton équipe." accent="Au complet.">
            Invite tes amis, ouvre des places, accepte les joueurs qui veulent te rejoindre.
          </Etape>
          <figure aria-label="Illustration d'un match à cinq contre cinq" className="panneau-match apparait">
            <div className="flex items-center justify-between border-b border-papier/15 pb-5 text-[0.65rem] tracking-widest text-sauge uppercase">
              <span className="text-citron">Illustration</span>
              <span>Jeu. · 20:00</span>
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center py-7 text-center">
              <div className="equipe">
                <span className="avatars" aria-hidden="true">
                  <span>YA</span>
                  <span>OM</span>
                  <span>+3</span>
                </span>
                <small>Équipe A</small>
                <strong>Atlas Club</strong>
              </div>
              <div className="px-4">
                <span className="text-[0.6rem] tracking-widest text-citron">5 × 5</span>
                <strong className="block font-titre text-4xl font-extrabold text-papier">VS</strong>
              </div>
              <div className="equipe">
                <span className="avatars" aria-hidden="true">
                  <span>AM</span>
                  <span>SA</span>
                  <span>+3</span>
                </span>
                <small>Équipe B</small>
                <strong>Red Lions</strong>
              </div>
            </div>
            <div aria-hidden="true" className="schema-terrain">
              <span className="rond-central" />
              <span className="surface gauche" />
              <span className="surface droite" />
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <i key={n} className={`joueur joueur-${n}`}>
                  {n}
                </i>
              ))}
            </div>
            <figcaption className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-6 text-xs text-sauge">
              <span>8/10 joueurs confirmés</span>
              <span aria-hidden="true" className="barre-progression">
                <i />
              </span>
            </figcaption>
          </figure>
        </div>

        <div className="etape-ligne">
          <Etape numero="03 — Paie" titre="Ta part." accent="Comme tu veux.">
            Règle en ligne avant le match, ou sur place si le terrain l'accepte. Le prix est toujours celui du terrain.
          </Etape>
          <ul aria-label="Moyens de paiement" className="grid gap-4 apparait sm:grid-cols-2">
            <li className="carte-paiement">
              <strong className="font-titre text-lg text-papier">En ligne</strong>
              <span className="text-sm text-sauge">Ta place est confirmée tout de suite.</span>
            </li>
            <li className="carte-paiement">
              <strong className="font-titre text-lg text-papier">Sur place</strong>
              <span className="text-sm text-sauge">Si le terrain l'accepte, tu règles en arrivant.</span>
            </li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="titre-final" className="appel-final">
        <div className="relative z-20 apparait">
          <p className="etiquette">À toi de jouer</p>
          <h2
            id="titre-final"
            className="text-[clamp(2.6rem,5vw,4.75rem)] leading-[0.98] font-semibold tracking-[-0.05em] text-papier"
          >
            Le terrain
            <br />
            <em className="text-citron">t'attend.</em>
          </h2>
          <p className="mt-6 mb-8 text-sauge">Ton prochain match n'est qu'à quelques clics.</p>
          <Link to="/inscription" className="bouton-principal">
            Commencer
            <Fleche />
          </Link>
        </div>
        <footer className="pied-de-page">
          <Logo />
          <span className="hidden sm:inline">Football. Amis. Partout au Maroc.</span>
          <span>© 2026 TeamSlot</span>
        </footer>
      </section>
    </div>
  )
}
