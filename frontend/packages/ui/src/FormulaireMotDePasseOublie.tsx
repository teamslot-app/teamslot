import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { demanderCodeMotDePasse, ErreurAuth, reinitialiserMotDePasse } from './auth/actions'
import { motDePasseValide, reglesMotDePasse } from './motDePasse'
import Alerte from './ui/Alerte'
import Champ from './ui/Champ'
import CriteresMotDePasse from './ui/CriteresMotDePasse'
import Info from './ui/Info'

/** Délai entre deux envois, comme la limite du serveur (1 par minute). */
const ATTENTE_RENVOI_S = 60
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Mot de passe oublié, pour les deux plateformes (joueur et gérant) : 1. l'e-mail du compte, 2. le code reçu et le
 * nouveau mot de passe. L'écran ne dit jamais si un compte existe. L'e-mail et le code restent en mémoire.
 */
export default function FormulaireMotDePasseOublie({ classeBouton }: { classeBouton: string }) {
  const navigate = useNavigate()
  const [etape, setEtape] = useState<1 | 2>(1)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [attente, setAttente] = useState(0)
  // Le surnom et le téléphone ne sont pas connus ici : le serveur les vérifie aussi.
  const contexte = { nom: '', email, telephone: '' }

  useEffect(() => {
    if (attente <= 0) return
    const minuterie = setTimeout(() => setAttente((s) => s - 1), 1000)
    return () => clearTimeout(minuterie)
  }, [attente])

  async function essayer(action: () => Promise<void>) {
    if (enCours) return
    setErreur(null)
    setEnCours(true)
    try {
      await action()
    } catch (err) {
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
    } finally {
      setEnCours(false)
    }
  }

  const envoyerCode = () =>
    essayer(async () => {
      await demanderCodeMotDePasse(email.trim())
      setCode('')
      setEtape(2)
      setAttente(ATTENTE_RENVOI_S)
    })

  function soumettre(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (etape === 1) {
      if (EMAIL.test(email.trim())) void envoyerCode()
      else setErreur('Entre l’adresse e-mail de ton compte.')
      return
    }
    if (!/^\d{6}$/.test(code)) setErreur('Le code fait 6 chiffres.')
    else if (!motDePasseValide(password, contexte)) setErreur('Le mot de passe ne respecte pas encore toutes les règles.')
    else if (password !== confirmation) setErreur('Les deux mots de passe sont différents.')
    else
      void essayer(async () => {
        await reinitialiserMotDePasse(email.trim(), code, password)
        navigate('/connexion', { replace: true, state: { info: 'Mot de passe changé. Tu peux te connecter.' } })
      })
  }

  return (
    <form onSubmit={soumettre} noValidate className="flex flex-col gap-5">
      {etape === 1 ? (
        <Champ
          key="email"
          libelle="Adresse e-mail du compte"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      ) : (
        <>
          <Info>{`Si un compte utilise ${email.trim()}, un code vient de partir. Pense aux spams.`}</Info>
          <Champ
            key="code"
            libelle="Code reçu par e-mail"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aide="6 chiffres, valable 15 minutes."
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <Champ
            libelle="Nouveau mot de passe"
            type="password"
            name="newPassword"
            autoComplete="new-password"
            maxLength={128}
            aide={<CriteresMotDePasse regles={reglesMotDePasse(password, contexte)} />}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Champ
            libelle="Confirme le nouveau mot de passe"
            type="password"
            name="confirmation"
            autoComplete="new-password"
            required
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </>
      )}
      {erreur && <Alerte>{erreur}</Alerte>}
      <button type="submit" disabled={enCours} className={`${classeBouton} mt-2 self-start disabled:opacity-60`}>
        {enCours ? 'Envoi…' : etape === 1 ? 'Recevoir un code' : 'Changer mon mot de passe'}
      </button>
      {etape === 2 && (
        <button
          type="button"
          onClick={() => void envoyerCode()}
          disabled={attente > 0 || enCours}
          className="self-start text-sm font-semibold text-sauge underline-offset-4 hover:text-papier hover:underline disabled:no-underline disabled:opacity-60"
        >
          {attente > 0 ? `Renvoyer le code (dans ${attente} s)` : 'Renvoyer le code'}
        </button>
      )}
    </form>
  )
}
