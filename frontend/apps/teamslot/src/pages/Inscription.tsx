import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ErreurAuth, ErreurInscription } from '@teamslot/ui/auth/actions'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import { motDePasseValide, reglesMotDePasse } from '@teamslot/ui/motDePasse'
import { composerNumero, numeroValide, PAYS_PAR_DEFAUT, type Pays } from '@teamslot/ui/pays'
import Alerte from '@teamslot/ui/ui/Alerte'
import Champ from '@teamslot/ui/ui/Champ'
import ChampTelephone from '@teamslot/ui/ui/ChampTelephone'
import CriteresMotDePasse from '@teamslot/ui/ui/CriteresMotDePasse'
import EcranAuth from './EcranAuth'

type Champs = 'displayName' | 'email' | 'telephone' | 'naissance' | 'password' | 'confirmation'
type Erreurs = Partial<Record<Champs, string>>
type Etape = 1 | 2 | 3

/** Les trois étapes : peu de champs à la fois, et on ne passe à la suivante que si celle-ci est correcte. */
const ETAPES: Record<Etape, { titre: string; champs: Champs[] }> = {
  1: { titre: 'Toi', champs: ['displayName', 'naissance'] },
  2: { titre: 'Pour te joindre', champs: ['email', 'telephone'] },
  3: { titre: 'Ton mot de passe', champs: ['password', 'confirmation'] },
}

/**
 * SCRUM-140 — adresse de la plateforme propriétaire (apps/gerant), fixée au build : .env.development en local,
 * variable VITE_URL_PLATEFORME_GERANT au déploiement (SCRUM-142). Absente : le lien n'est pas affiché.
 */
const URL_PLATEFORME_GERANT: string | undefined = import.meta.env.VITE_URL_PLATEFORME_GERANT

const aujourdhui = () => new Date().toISOString().slice(0, 10)

/**
 * SCRUM-135 — inscription v2 : e-mail, téléphone en deux parties, date de naissance, mot de passe solide confirmé.
 * En trois étapes (toi, pour te joindre, mot de passe) : chaque étape est vérifiée avant de passer à la suivante,
 * « Retour » garde ce qui a été saisi, et une erreur du serveur ramène à l'étape du champ concerné. Tout reste en
 * mémoire (aucun stockage du navigateur) ; une seule requête est envoyée, à la fin.
 */
export default function Inscription() {
  const { estConnecte, sInscrire } = useAuth()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [pays, setPays] = useState<Pays>(PAYS_PAR_DEFAUT)
  const [numero, setNumero] = useState('')
  const [naissance, setNaissance] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [etape, setEtape] = useState<Etape>(1)
  const formulaire = useRef<HTMLFormElement>(null)
  const titreEtape = useRef<HTMLHeadingElement>(null)
  const premierRendu = useRef(true)

  // à chaque changement d'étape, le focus va sur son titre : le lecteur d'écran annonce « Étape 2 sur 3 … »
  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false
      return
    }
    titreEtape.current?.focus()
  }, [etape])

  const telephone = composerNumero(pays, numero)
  const contexte = { nom: displayName, email, telephone }
  const regles = useMemo(
    () => reglesMotDePasse(password, { nom: displayName, email, telephone }),
    [password, displayName, email, telephone],
  )

  if (estConnecte) return <Navigate to="/terrains" replace />

  function verifier(): Erreurs {
    const e: Erreurs = {}
    if (!displayName.trim()) e.displayName = 'Entre le nom que verront tes coéquipiers.'
    if (!naissance || naissance < '1900-01-01' || naissance >= aujourdhui()) e.naissance = 'Entre ta date de naissance.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      e.email = 'Entre une adresse e-mail valide, par exemple nom@gmail.com.'
    if (!numeroValide(pays, telephone)) e.telephone = `Ce numéro n'est pas valide pour ${pays.nom}.`
    if (!motDePasseValide(password, contexte)) e.password = 'Le mot de passe ne respecte pas encore toutes les règles.'
    if (confirmation !== password) e.confirmation = 'Les deux mots de passe ne sont pas identiques.'
    return e
  }

  /** Erreurs des seules étapes jusqu'à « jusqua » (les suivantes ne sont pas encore remplies). */
  function erreursJusqua(jusqua: Etape): Erreurs {
    const toutes = verifier()
    const gardees: Erreurs = {}
    for (let n = 1 as Etape; n <= jusqua; n = (n + 1) as Etape) {
      for (const champ of ETAPES[n].champs) if (toutes[champ]) gardees[champ] = toutes[champ]
    }
    return gardees
  }

  function premiereEtapeEnErreur(e: Erreurs): Etape | null {
    for (const n of [1, 2, 3] as Etape[]) if (ETAPES[n].champs.some((c) => e[c])) return n
    return null
  }

  function placerCurseurSurErreur() {
    // on place le curseur sur le premier champ à corriger
    requestAnimationFrame(() => formulaire.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
  }

  function retour() {
    setErreur(null)
    setErreurs({})
    setEtape((n) => Math.max(1, n - 1) as Etape)
  }

  async function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (enCours) return
    setErreur(null)
    const trouvees = erreursJusqua(etape)
    setErreurs(trouvees)
    const enErreur = premiereEtapeEnErreur(trouvees)
    if (enErreur) {
      if (enErreur !== etape) setEtape(enErreur)
      placerCurseurSurErreur()
      return
    }
    if (etape < 3) {
      setEtape((etape + 1) as Etape)
      return
    }
    setEnCours(true)
    try {
      await sInscrire({
        displayName: displayName.trim(),
        email: email.trim(),
        phone: telephone,
        phoneCountry: pays.code,
        birthDate: naissance,
        password,
      })
      // SCRUM-135 : le compte est créé, l'e-mail doit être vérifié avant la première connexion
      navigate('/verification', { state: { email: email.trim() } })
    } catch (err) {
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
      // le serveur refuse un champ d'une étape précédente : on y ramène la personne, avec le message
      if (err instanceof ErreurInscription && err.etape) setEtape(err.etape)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <EcranAuth
      titre="Créer un compte"
      sousTitre="Ton équipe t'attend. Une minute suffit."
      bas={
        <>
          Déjà un compte ?{' '}
          <Link to="/connexion" className="lien-secondaire">
            Se connecter
          </Link>
          <br />
          <Link to="/mot-de-passe-oublie" className="lien-secondaire mt-3">
            Mot de passe oublié ?
          </Link>
          {URL_PLATEFORME_GERANT && (
            <span className="mt-3 block">
              Tu gères un terrain ?{' '}
              <a href={URL_PLATEFORME_GERANT} className="lien-secondaire">
                Inscris-le sur TeamSlot Gérant
              </a>
            </span>
          )}
        </>
      }
    >
      <ol aria-label="Étapes de l'inscription" className="mb-6 flex gap-2">
        {([1, 2, 3] as Etape[]).map((n) => (
          <li
            key={n}
            aria-current={n === etape ? 'step' : undefined}
            className={`h-1.5 flex-1 rounded-full ${n <= etape ? 'bg-citron' : 'bg-sauge/25'}`}
          >
            <span className="sr-only">
              Étape {n} : {ETAPES[n].titre}
              {n < etape ? ' (faite)' : ''}
            </span>
          </li>
        ))}
      </ol>
      <form ref={formulaire} onSubmit={soumettre} noValidate className="flex flex-col gap-5">
        <h2 ref={titreEtape} tabIndex={-1} className="font-titre text-xl font-semibold text-papier focus:outline-none">
          <span className="block text-xs font-bold tracking-[0.2em] text-citron uppercase">Étape {etape} sur 3</span>
          {ETAPES[etape].titre}
        </h2>
        {etape === 1 && (
          <>
            <Champ
              libelle="Nom affiché"
              name="displayName"
              autoComplete="nickname"
              maxLength={40}
              aide="C'est le nom que verront tes coéquipiers."
              required
              erreur={erreurs.displayName}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <Champ
              libelle="Date de naissance"
              type="date"
              name="birthDate"
              autoComplete="bday"
              min="1900-01-01"
              max={aujourdhui()}
              required
              erreur={erreurs.naissance}
              value={naissance}
              onChange={(e) => setNaissance(e.target.value)}
            />
          </>
        )}
        {etape === 2 && (
          <>
            <Champ
              libelle="Adresse e-mail"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder="nom@gmail.com"
              aide="On t'enverra un code à 6 chiffres pour la vérifier."
              required
              erreur={erreurs.email}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <ChampTelephone pays={pays} onPays={setPays} numero={numero} onNumero={setNumero} erreur={erreurs.telephone} />
          </>
        )}
        {etape === 3 && (
          <>
            <Champ
              libelle="Mot de passe"
              type="password"
              name="password"
              autoComplete="new-password"
              maxLength={128}
              aide={<CriteresMotDePasse regles={regles} />}
              required
              erreur={erreurs.password}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Champ
              libelle="Confirme le mot de passe"
              type="password"
              name="confirmation"
              autoComplete="new-password"
              required
              erreur={erreurs.confirmation}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </>
        )}
        {erreur && <Alerte>{erreur}</Alerte>}
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="submit" disabled={enCours} className="bouton-principal disabled:opacity-60">
            {etape < 3 ? 'Continuer' : enCours ? 'Création…' : 'Créer mon compte'}
          </button>
          {etape > 1 && (
            <button type="button" onClick={retour} className="lien-secondaire">
              Retour
            </button>
          )}
        </div>
      </form>
    </EcranAuth>
  )
}
