import { Suspense, lazy, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import '../accueil/accueil.css'
import { peutAfficher3D } from '../accueil/peutAfficher3D'
import Logo from '../ui/Logo'
import { useAimant } from '../ui/useAimant'

// three.js ne se télécharge QUE sur l'accueil, et seulement si le ballon 3D peut s'afficher
const BallonDefilement = lazy(() => import('../accueil/BallonDefilement'))

/** SCRUM-140 — plateforme des gérants de terrain (comme sur l'inscription) ; absente : le bloc gérants est masqué. */
const URL_PLATEFORME_GERANT: string | undefined = import.meta.env.VITE_URL_PLATEFORME_GERANT

const VILLES = [
  'Tanger',
  'Tétouan',
  'Rabat',
  'Salé',
  'Kénitra',
  'Casablanca',
  'El Jadida',
  'Fès',
  'Meknès',
  'Marrakech',
  'Agadir',
  'Oujda',
  'Nador',
  'Laâyoune',
  'Dakhla',
]

const AVANT_APRES = [
  {
    avant: 'Tu appelles trois terrains pour savoir s’il reste un créneau.',
    apres: 'Tu vois les créneaux libres d’un coup d’œil.',
  },
  { avant: 'Un groupe WhatsApp de soixante messages.', apres: 'Une page de match, à partager en un lien.' },
  { avant: 'Un joueur lâche une heure avant.', apres: 'Tu ouvres une place, quelqu’un du coin la prend.' },
  { avant: '« Qui a payé ? »', apres: 'Chacun paie sa part, en ligne ou sur place.' },
]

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

/** Mini-terrain dessiné (vignette de la carte d'exemple) : aucune photo, donc aucune licence à vérifier. */
function MiniTerrain({ format }: { format: string }) {
  return (
    <span aria-hidden="true" className="mini-terrain">
      <span className="mini-terrain-format">{format}</span>
    </span>
  )
}

/** Titre de section : une ligne droite, puis un mot en italique citron. */
function TitreSection({ id, debut, accent }: { id: string; debut: string; accent: string }) {
  return (
    <h2 id={id} className="text-[clamp(2.3rem,4.6vw,4.25rem)] leading-[0.98] font-semibold tracking-[-0.05em] text-papier">
      {debut}{' '}
      <br className="hidden sm:block" />
      <em className="text-citron">{accent}</em>
    </h2>
  )
}

function Atout({ titre, children, grand = false }: { titre: string; children: ReactNode; grand?: boolean }) {
  return (
    <li className={`carte-atout apparait ${grand ? 'md:col-span-2 md:row-span-2' : ''}`}>
      <h3 className="font-titre text-xl font-semibold text-papier">{titre}</h3>
      <p className="mt-2 text-sm leading-relaxed text-sauge">{children}</p>
    </li>
  )
}

/**
 * Page publique (maquette Figma « Terrain de nuit ») pensée pour donner envie : le problème du visiteur d'abord
 * (« 40 messages pour un 5 contre 5 »), puis la solution (avant / avec TeamSlot, atouts, confiance), et un
 * appel final. Le vrai ballon 3D suit le défilement ; sans WebGL ou avec « réduire les animations », un ballon
 * dessiné et fixe le remplace. Aucune donnée inventée présentée comme réelle (ni chiffres, ni avis) : la carte
 * de réservation est marquée « Exemple », et chaque atout correspond à une fonction qui existe. Toutes les
 * actions mènent à l'inscription ou à la connexion : elles ne dépendent jamais du ballon.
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

      {/* ① l'accroche : le problème que tout le monde connaît */}
      <section id="accueil" className="hero">
        <div aria-hidden="true" className="hero-fond">
          <span className="hero-pelouse" />
          <span className="hero-ligne" />
          <span className="hero-rond" />
        </div>
        <div className="relative z-20 mx-[7vw] max-w-3xl pt-28 pb-24 md:mx-[8vw]">
          <p className="etiquette">Le foot entre potes, sans la prise de tête</p>
          <h1 className="text-[clamp(2.9rem,6vw,5.75rem)] leading-[0.93] font-semibold tracking-[-0.05em] text-papier">
            Fini les 40 messages{' '}
            <br />
            <em className="text-citron">pour un 5 contre 5.</em>
          </h1>
          <p className="mt-7 max-w-md text-lg leading-relaxed text-sauge">
            Réserve un terrain, invite ta bande, partage la note. Partout au Maroc, en quelques minutes.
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

      {/* ② partout au Maroc : un bandeau de villes qui défile (la 2e copie sert à la boucle, cachée aux lecteurs d'écran) */}
      <section aria-label="Villes" className="bandeau-villes">
        <div className="bandeau-piste">
          <ul aria-label="Partout au Maroc" className="bandeau-liste">
            {VILLES.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
          <ul aria-hidden="true" className="bandeau-liste">
            {VILLES.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* ③ avant / avec TeamSlot */}
      <section aria-labelledby="titre-avant-apres" className="section-sombre">
        <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-28 md:px-8">
          <p className="etiquette">Avant / avec TeamSlot</p>
          <TitreSection id="titre-avant-apres" debut="Moins d’organisation." accent="Plus de foot." />
          <div className="mt-14 grid gap-5 md:grid-cols-2">
            <div className="colonne-avant apparait">
              <h3 className="mb-5 font-titre text-sm font-bold tracking-[0.2em] text-sauge uppercase">Avant</h3>
              <ul className="flex flex-col gap-4">
                {AVANT_APRES.map((l) => (
                  <li key={l.avant} className="ligne-avant">
                    {l.avant}
                  </li>
                ))}
              </ul>
            </div>
            <div className="colonne-apres apparait">
              <h3 className="mb-5 font-titre text-sm font-bold tracking-[0.2em] text-citron uppercase">Avec TeamSlot</h3>
              <ul className="flex flex-col gap-4">
                {AVANT_APRES.map((l) => (
                  <li key={l.apres} className="ligne-apres">
                    {l.apres}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ④ les atouts : uniquement des fonctions qui existent */}
      <section aria-labelledby="titre-atouts" className="etapes">
        <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-28 md:px-8">
          <p className="etiquette">Ce que tu peux faire</p>
          <TitreSection id="titre-atouts" debut="Tout ton match," accent="au même endroit." />
          <ul className="grille-atouts mt-14">
            <li className="carte-atout carte-atout-equipe apparait md:col-span-2 md:row-span-2">
              <h3 className="font-titre text-2xl font-semibold text-papier">Complète ton équipe</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-sauge">
                Il te manque deux joueurs ? Ouvre des places : les joueurs du coin demandent à venir, et tu acceptes qui
                tu veux.
              </p>
              <div aria-hidden="true" className="schema-terrain mt-6">
                <span className="rond-central" />
                <span className="surface gauche" />
                <span className="surface droite" />
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <i key={n} className={`joueur joueur-${n}`}>
                    {n}
                  </i>
                ))}
              </div>
              <p className="mt-4 flex items-center gap-4 text-xs text-sauge">
                <span>Illustration · 8/10 joueurs</span>
                <span aria-hidden="true" className="barre-progression">
                  <i />
                </span>
              </p>
            </li>
            <Atout titre="Créneaux en direct">Tu réserves en ligne : le créneau est bloqué pour toi tout de suite.</Atout>
            <Atout titre="Paie ta part">En ligne avant le match, ou sur place si le terrain l’accepte.</Atout>
            <Atout titre="Retrouve tes potes">Cherche-les par leur surnom et ajoute-les à ton match.</Atout>
            <Atout titre="Tes matchs à venir">Tous tes matchs au même endroit, même ceux où l’on t’a invité.</Atout>
          </ul>
        </div>
      </section>

      {/* ⑤ confiance : un vrai argument, vérifié par les tests du serveur (SCRUM-82) */}
      <section aria-labelledby="titre-confiance" className="section-sombre">
        <div className="relative z-20 mx-auto grid max-w-6xl items-center gap-10 px-[7vw] py-24 md:grid-cols-[1.2fr_1fr] md:px-8">
          <div className="apparait">
            <p className="etiquette">Tes données</p>
            <TitreSection id="titre-confiance" debut="Ton numéro" accent="reste privé." />
          </div>
          <p className="carte-confiance apparait">
            Les autres joueurs ne voient que ton <strong className="text-papier">surnom</strong>. Jamais ton téléphone,
            jamais ton e-mail. Ton mot de passe est protégé, et rien n’est gardé dans ton navigateur.
          </p>
        </div>
      </section>

      {/* ⑥ les gérants de terrain (si la plateforme gérant est configurée) */}
      {URL_PLATEFORME_GERANT && (
        <section aria-labelledby="titre-gerants" className="etapes">
          <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-24 md:px-8">
            <div className="carte-gerants apparait">
              <div>
                <p className="etiquette">Pour les gérants</p>
                <h2 id="titre-gerants" className="font-titre text-3xl font-semibold text-papier md:text-4xl">
                  Tu gères un terrain ?
                </h2>
                <p className="mt-3 max-w-lg text-sauge">
                  Remplis tes créneaux vides et gère tes réservations au même endroit.
                </p>
              </div>
              <a href={URL_PLATEFORME_GERANT} className="bouton-principal">
                Découvrir TeamSlot Gérant
                <Fleche />
              </a>
            </div>
          </div>
        </section>
      )}

      {/* ⑦ comment ça marche, en court */}
      <section id="comment" aria-labelledby="titre-comment" className="section-sombre">
        <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-24 md:px-8">
          <h2 id="titre-comment" className="etiquette">
            Comment ça marche
          </h2>
          <ol className="grid gap-5 md:grid-cols-3">
            <li className="etape-courte apparait">
              <span>01</span>
              <strong>Trouve</strong>
              Un terrain et un créneau libre près de chez toi.
            </li>
            <li className="etape-courte apparait">
              <span>02</span>
              <strong>Organise</strong>
              Invite ta bande, ouvre des places s’il en manque.
            </li>
            <li className="etape-courte apparait">
              <span>03</span>
              <strong>Joue</strong>
              Chacun paie sa part. Il ne reste qu’à jouer.
            </li>
          </ol>
        </div>
      </section>

      {/* ⑧ l'appel final */}
      <section aria-labelledby="titre-final" className="appel-final">
        <div className="relative z-20 apparait">
          <p className="etiquette">À toi de jouer</p>
          <h2
            id="titre-final"
            className="text-[clamp(2.6rem,5vw,4.75rem)] leading-[0.98] font-semibold tracking-[-0.05em] text-papier"
          >
            Ton prochain match{' '}
            <br />
            <em className="text-citron">commence ici.</em>
          </h2>
          <p className="mt-6 mb-8 text-sauge">Crée ton compte en une minute. C’est parti.</p>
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
