import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import '../accueil/accueil.css'
import CoupDEnvoi from '../accueil/CoupDEnvoi'
import GardeFou3D from '../accueil/GardeFou3D'
import { useRalentiAuSurvol, useVisible } from '../accueil/crochets'
import { Etiquette, Mots, Onglets, TitreSection, type Onglet } from '../accueil/morceaux'
import { peutAfficher3D } from '../accueil/peutAfficher3D'
import Logo from '../ui/Logo'
import { useAimant } from '../ui/useAimant'

// three.js ne se télécharge QUE sur l'accueil, et seulement si la sphère 3D peut s'afficher
const SphereParticules = lazy(() => import('../accueil/SphereParticules'))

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
  {
    avant: 'Un groupe WhatsApp de soixante messages.',
    apres: 'Une page de match, à partager en un lien.',
  },
  {
    avant: 'Un joueur lâche une heure avant.',
    apres: 'Tu ouvres une place, quelqu’un du coin la prend.',
  },
  {
    avant: '« Qui a payé ? »',
    apres: 'Chacun paie sa part, en ligne ou sur place.',
  },
]

/** La phrase de « Une phrase suffit » : les mots clés deviennent les étiquettes du match. */
const PHRASE: { mot: string; cle?: boolean }[] = [
  { mot: 'Foot' },
  { mot: '5c5', cle: true },
  { mot: 'jeudi', cle: true },
  { mot: '20h', cle: true },
  { mot: 'à' },
  { mot: 'Guéliz,', cle: true },
  { mot: 'il' },
  { mot: 'nous' },
  { mot: 'manque', cle: true },
  { mot: '2.', cle: true },
]
const JETONS_PHRASE = [
  { nom: 'Format', valeur: '5 contre 5' },
  { nom: 'Créneau', valeur: 'Jeudi · 20:00' },
  { nom: 'Quartier', valeur: 'Guéliz' },
  { nom: 'Places ouvertes', valeur: '2 joueurs' },
]

/** Le fil d'un match type (exemple) : du créneau réservé au match prêt. */
const FIL_DU_MATCH = [
  { heure: '18:02', texte: 'Créneau bloqué · terrain de Guéliz, 20:00–21:00' },
  { heure: '18:03', texte: 'Invitations envoyées à 7 potes' },
  { heure: '18:20', texte: '6 potes ont dit oui' },
  { heure: '18:41', texte: 'Places ouvertes prises par des joueurs du coin' },
  { heure: '19:05', texte: '10 parts sur 10 réglées' },
]

const GARANTIES = [
  {
    titre: 'Ton numéro reste privé',
    texte: 'Les autres joueurs ne voient que ton surnom. Jamais ton téléphone, jamais ton e-mail.',
  },
  {
    titre: 'Le prix vient du terrain',
    texte: 'Il est calculé par notre serveur à partir des tarifs du terrain, pas par ton navigateur.',
  },
  {
    titre: 'Ton mot de passe est protégé',
    texte: 'Il est haché avec BCrypt : personne ne peut le lire, pas même nous.',
  },
  {
    titre: 'Rien dans ton navigateur',
    texte: 'Ta session reste en mémoire : aucun cookie ni stockage local à voler.',
  },
]

const QUESTIONS = [
  {
    q: 'C’est payant ?',
    r: 'Créer ton compte est gratuit. Tu paies seulement ta part du terrain, en ligne ou sur place si le terrain l’accepte.',
  },
  {
    q: 'Et si un joueur annule ?',
    r: 'Tu ouvres sa place : les joueurs du coin peuvent demander à venir, et c’est toi qui acceptes.',
  },
  {
    q: 'Mes potes doivent-ils avoir un compte ?',
    r: 'Oui, pour rejoindre le match et payer leur part. Ça prend une minute, et tu les retrouves ensuite par leur surnom.',
  },
  {
    q: 'Quels terrains je trouve ?',
    r: 'Ceux dont les gérants sont inscrits sur TeamSlot. Cherche par ville pour voir ceux près de chez toi.',
  },
  {
    q: 'Qui voit mes coordonnées ?',
    r: 'Personne d’autre que toi. Dans un match, les autres joueurs voient seulement ton surnom.',
  },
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

function Repere() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="bandeau-repere" strokeWidth="1.8">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  )
}

/** Sphère de points dessinée en CSS : remplace la sphère 3D sans WebGL ou avec « réduire les animations ». */
function SphereCss() {
  return (
    <div aria-hidden="true" className="sphere-css">
      <span className="sphere-css-points" />
      <span className="sphere-css-anneau a1" />
      <span className="sphere-css-anneau a2" />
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

function Atout({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <li className="carte-atout apparait">
      <h3 className="font-titre text-xl font-semibold text-papier">{titre}</h3>
      <p className="mt-2 text-sm leading-relaxed text-sauge">{children}</p>
    </li>
  )
}

/** Bandeau des villes (inspiré du « logo cloud ») : titre en deux tons, filets fondus, défilement qui ralentit au survol. */
function BandeauVilles() {
  const piste = useRalentiAuSurvol<HTMLDivElement>()
  return (
    <section aria-labelledby="titre-villes" className="bandeau-villes">
      <span aria-hidden="true" className="bandeau-lueur" />
      <h2 id="titre-villes" className="bandeau-titre">
        <span className="text-sauge">Partout au Maroc.</span> <br />
        <span className="font-semibold text-papier">Du nord au sud, ton prochain terrain.</span>
      </h2>
      <span aria-hidden="true" className="filet filet-court" />
      <div ref={piste} className="bandeau-fenetre">
        <div className="bandeau-piste">
          {/* la 2e copie sert seulement à la boucle : cachée aux lecteurs d'écran */}
          {[false, true].map((copie) => (
            <ul
              key={String(copie)}
              aria-label={copie ? undefined : 'Partout au Maroc'}
              aria-hidden={copie || undefined}
              className="bandeau-liste"
            >
              {VILLES.map((v) => (
                <li key={v}>
                  <Repere />
                  {v}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <span aria-hidden="true" className="filet" />
    </section>
  )
}

/**
 * « De l'idée au match » : section épinglée ; au défilement, la phrase (ce que tu as en tête) s'allume, puis ses
 * mots clés deviennent les champs que tu remplis dans TeamSlot, et la sphère les aspire. Ce n'est pas une saisie
 * en langage naturel : c'est une image du formulaire. Sans 3D ou sans animation au défilement : tout est affiché.
 */
function PhraseMatch() {
  return (
    <section id="phrase" aria-labelledby="titre-phrase" className="phrase">
      <div className="phrase-epingle">
        <div className="relative z-20 mx-auto w-full max-w-6xl px-[7vw] md:px-8">
          <Etiquette numero="02">De l’idée au match</Etiquette>
          <TitreSection id="titre-phrase" debut="Un match en tête ?" accent="Quelques clics suffisent." />
          <p className="phrase-texte">
            <span className="sr-only">Exemple de match que tu as en tête : </span>«{' '}
            {PHRASE.map((m, i) => (
              <span key={i}>
                {i > 0 && ' '}
                <span className={`mot-phrase ${m.cle ? 'cle' : ''}`}>{m.mot}</span>
              </span>
            ))}{' '}
            »
          </p>
          <ul aria-label="Ce que tu renseignes dans TeamSlot" className="phrase-jetons">
            {JETONS_PHRASE.map((j) => (
              <li key={j.nom} className="jeton-phrase">
                <small>{j.nom}</small>
                {j.valeur}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/** Le fil d'un match (exemple) : les lignes s'écrivent une à une quand la carte arrive à l'écran. */
function FilDuMatch() {
  const { ref, visible } = useVisible<HTMLDivElement>()
  return (
    <section aria-labelledby="titre-fil" className="etapes">
      <div className="relative z-20 mx-auto grid max-w-6xl items-center gap-12 px-[7vw] py-28 md:grid-cols-[1fr_1.15fr] md:px-8">
        <div>
          <Etiquette numero="03">Le fil du match</Etiquette>
          <TitreSection id="titre-fil" debut="Du créneau au coup d’envoi," accent="tout est suivi." />
          <p className="mt-6 max-w-md leading-relaxed text-sauge">
            Qui vient, qui manque, qui a payé : tout s’affiche au même endroit, pour toute l’équipe.
          </p>
        </div>
        <figure ref={ref} aria-label="Exemple de fil de match" className={`fil-match ${visible ? 'visible' : ''}`}>
          <div className="fil-match-entete">
            <span aria-hidden="true" className="fil-match-points">
              <i />
              <i />
              <i />
            </span>
            <span>Exemple · match du jeudi, 20:00</span>
          </div>
          <ol className="fil-match-lignes">
            {FIL_DU_MATCH.map((l) => (
              <li key={l.heure}>
                <time>{l.heure}</time>
                <span>{l.texte}</span>
              </li>
            ))}
            <li className="fil-match-fin">
              <time>19:06</time>
              <span>Match prêt ✓</span>
            </li>
          </ol>
          <p className="fil-match-pied">
            <span>Places : 10/10</span>
            <span>Parts : 10/10</span>
            <span className="text-citron">Prêt à jouer</span>
          </p>
        </figure>
      </div>
    </section>
  )
}

const ONGLETS_COMMENT: Onglet[] = [
  {
    id: 'trouve',
    numero: '01',
    titre: 'Trouve',
    texte:
      'Cherche par ville, choisis un terrain et un créneau libre. Le créneau est bloqué pour toi dès que tu réserves.',
    apercu: (
      <ul aria-label="Exemple de créneaux" className="apercu-creneaux">
        <li>19:00 · libre</li>
        <li className="choisi">20:00 · libre</li>
        <li className="pris">21:00 · pris</li>
      </ul>
    ),
  },
  {
    id: 'organise',
    numero: '02',
    titre: 'Organise',
    texte: 'Invite ta bande par leur surnom. Il en manque ? Ouvre des places pour les joueurs du coin.',
    apercu: (
      <p className="apercu-equipe">
        <span className="sr-only">Exemple : </span>
        <span className="apercu-equipe-chiffre">8/10</span>
        <span aria-hidden="true" className="barre-progression">
          <i />
        </span>
        <small>2 places ouvertes</small>
      </p>
    ),
  },
  {
    id: 'joue',
    numero: '03',
    titre: 'Joue',
    texte: 'Chacun paie sa part, en ligne ou sur place. Il ne reste qu’à enfiler les crampons.',
    apercu: (
      <p className="apercu-part">
        <small>Exemple · ta part</small>
        <strong>15 MAD</strong>
        <span>150 MAD ÷ 10 joueurs</span>
      </p>
    ),
  },
]

/**
 * Page publique (maquette Figma « Terrain de nuit ») pensée pour donner envie : le problème du visiteur d'abord
 * (« 40 messages pour un 5 contre 5 »), puis la solution (avant / avec, une phrase suffit, le fil du match, les
 * atouts, les étapes, les garanties, les questions) et un appel final. Les animations s'inspirent du template
 * Ordin (Hyperiux), réécrites pour TeamSlot. La sphère de particules suit le défilement ; sans WebGL ou avec
 * « réduire les animations », une sphère dessinée et fixe la remplace. Aucune donnée inventée présentée comme
 * réelle (ni chiffres, ni avis, ni logos) : les cartes sont marquées « Exemple ». Toutes les actions mènent à
 * l'inscription ou à la connexion : elles ne dépendent jamais de la 3D.
 */
export default function Accueil() {
  const [en3D, setEn3D] = useState(peutAfficher3D)
  // Si la 3D plante, l'accueil repasse en mode « sans 3D » au lieu d'afficher un écran noir
  const sans3D = useCallback(() => setEn3D(false), [])
  const [etape, setEtape] = useState(0)
  const surEtape = useCallback((n: number) => setEtape((e) => Math.max(e, n)), [])
  const aimant = useAimant<HTMLAnchorElement>()

  return (
    <div className={`accueil ${en3D ? 'avec-3d' : ''}`}>
      {en3D && (
        <>
          <CoupDEnvoi etape={etape} />
          <GardeFou3D surErreur={sans3D}>
            <Suspense fallback={null}>
              <SphereParticules surEtape={surEtape} />
            </Suspense>
          </GardeFou3D>
        </>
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
          <a href="#questions" className="text-sauge hover:text-papier">
            Questions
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

      {/* l'accroche : le problème que tout le monde connaît */}
      <section id="accueil" className="hero">
        <div aria-hidden="true" className="hero-fond">
          <span className="hero-pelouse" />
          <span className="hero-ligne" />
          <span className="hero-rond" />
        </div>
        <div className="relative z-20 mx-[7vw] max-w-3xl pt-28 pb-24 md:mx-[8vw]">
          <p className="etiquette">Le foot entre potes, sans la prise de tête</p>
          <h1 className="titre-hero text-[clamp(2.9rem,6vw,5.75rem)] leading-[0.93] font-semibold tracking-[-0.05em] text-papier">
            <Mots texte="Fini les 40 messages" /> <br />
            <em className="text-citron">
              <Mots texte="pour un 5 contre 5." />
            </em>
          </h1>
          <p className="hero-sous-titre mt-7 max-w-md text-lg leading-relaxed text-sauge">
            Réserve un terrain, invite ta bande, partage la note. Partout au Maroc, en quelques minutes.
          </p>
          <div className="hero-actions mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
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
          <div className="hero-sphere">
            <SphereCss />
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
            Fais défiler pour découvrir <i aria-hidden="true" />
          </p>
        )}
      </section>

      <BandeauVilles />

      {/* 01 — avant / avec TeamSlot */}
      <section aria-labelledby="titre-avant-apres" className="section-sombre">
        <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-28 md:px-8">
          <Etiquette numero="01">Avant / avec TeamSlot</Etiquette>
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
              <h3 className="mb-5 font-titre text-sm font-bold tracking-[0.2em] text-citron uppercase">
                Avec TeamSlot
              </h3>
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

      {/* 02 — une phrase suffit */}
      <PhraseMatch />

      {/* 03 — le fil du match */}
      <FilDuMatch />

      {/* 04 — les atouts : uniquement des fonctions qui existent */}
      <section aria-labelledby="titre-atouts" className="section-sombre">
        <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-28 md:px-8">
          <Etiquette numero="04">Ce que tu peux faire</Etiquette>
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
            <Atout titre="Créneaux en direct">
              Tu réserves en ligne : le créneau est bloqué pour toi tout de suite.
            </Atout>
            <Atout titre="Paie ta part">En ligne avant le match, ou sur place si le terrain l’accepte.</Atout>
            <Atout titre="Retrouve tes potes">Cherche-les par leur surnom et ajoute-les à ton match.</Atout>
            <Atout titre="Tes matchs à venir">Tous tes matchs au même endroit, même ceux où l’on t’a invité.</Atout>
          </ul>
        </div>
      </section>

      {/* 05 — comment ça marche, en onglets */}
      <section id="comment" aria-labelledby="titre-comment" className="etapes">
        <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-28 md:px-8">
          <Etiquette numero="05">Comment ça marche</Etiquette>
          <TitreSection id="titre-comment" debut="Trois étapes." accent="Pas une de plus." />
          <div className="mt-14">
            <Onglets libelle="Les étapes" onglets={ONGLETS_COMMENT} />
          </div>
        </div>
      </section>

      {/* 06 — les garanties : de vraies règles du serveur (BCrypt, prix calculé par venue-service, SCRUM-82) */}
      <section aria-labelledby="titre-garanties" className="section-sombre">
        <div className="relative z-20 mx-auto grid max-w-6xl gap-12 px-[7vw] py-28 md:grid-cols-[1fr_1.2fr] md:px-8">
          <div>
            <Etiquette numero="06">Nos garanties</Etiquette>
            <TitreSection id="titre-garanties" debut="Les plans changent." accent="Nos règles, non." />
          </div>
          <ol className="liste-garanties">
            {GARANTIES.map((g, i) => (
              <li key={g.titre} className="apparait">
                <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3 className="font-titre text-lg font-semibold text-papier">{g.titre}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-sauge">{g.texte}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 07 — questions fréquentes (details/summary : accessible sans JavaScript) */}
      <section id="questions" aria-labelledby="titre-questions" className="etapes">
        <div className="relative z-20 mx-auto max-w-4xl px-[7vw] py-28 md:px-8">
          <Etiquette numero="07">Questions</Etiquette>
          <TitreSection id="titre-questions" debut="Tu te demandes" accent="sûrement ça." />
          <div className="mt-12 flex flex-col">
            {QUESTIONS.map((q, i) => (
              <details key={q.q} className="question">
                <summary>
                  <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  {q.q}
                </summary>
                <p>{q.r}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* les gérants de terrain (si la plateforme gérant est configurée) */}
      {URL_PLATEFORME_GERANT && (
        <section aria-labelledby="titre-gerants" className="section-sombre">
          <div className="relative z-20 mx-auto max-w-6xl px-[7vw] py-24 md:px-8">
            <div className="carte-gerants apparait">
              <div>
                <Etiquette>Pour les gérants</Etiquette>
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

      {/* l'appel final : la sphère éclate puis se reforme ici */}
      <section id="final" aria-labelledby="titre-final" className="appel-final">
        <div className="relative z-20 apparait">
          <p className="etiquette">À toi de jouer</p>
          <h2
            id="titre-final"
            className="titre-revele text-[clamp(2.6rem,5vw,4.75rem)] leading-[0.98] font-semibold tracking-[-0.05em] text-papier"
          >
            <Mots texte="Ton prochain match" /> <br />
            <em className="text-citron">
              <Mots texte="commence ici." />
            </em>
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
