import { router } from 'expo-router'
import { useEffect, useState } from 'react'

import { demanderCodeMotDePasse, ErreurAuth, reinitialiserMotDePasse } from '../src/auth/actions'
import { deposer } from '../src/auth/passage'
import { motDePasseValide, reglesMotDePasse } from '../src/motDePasse'
import { Alerte } from '../src/ui/Alerte'
import { Bouton } from '../src/ui/Bouton'
import { Champ } from '../src/ui/Champ'
import { CriteresMotDePasse } from '../src/ui/CriteresMotDePasse'
import { EcranAuth } from '../src/ui/EcranAuth'
import { Info } from '../src/ui/Info'
import { Lien } from '../src/ui/Lien'

/** Délai entre deux envois, comme la limite du serveur (1 par minute). */
const ATTENTE_RENVOI_S = 60
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Mot de passe oublié, comme le web : 1. l'e-mail du compte, 2. le code reçu et le nouveau mot de passe. L'écran ne
 * dit jamais si un compte existe. L'e-mail et le code restent en mémoire.
 */
export default function MotDePasseOublie() {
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

  function soumettre() {
    if (etape === 1) {
      if (EMAIL.test(email.trim())) void envoyerCode()
      else setErreur('Entre l’adresse e-mail de ton compte.')
      return
    }
    if (!/^\d{6}$/.test(code)) setErreur('Le code fait 6 chiffres.')
    else if (!motDePasseValide(password, contexte))
      setErreur('Le mot de passe ne respecte pas encore toutes les règles.')
    else if (password !== confirmation) setErreur('Les deux mots de passe sont différents.')
    else
      void essayer(async () => {
        await reinitialiserMotDePasse(email.trim(), code, password)
        deposer({ info: 'Mot de passe changé. Tu peux te connecter.' })
        router.replace('/connexion')
      })
  }

  return (
    <EcranAuth
      titre="Mot de passe oublié"
      sousTitre="On t’envoie un code par e-mail pour en choisir un nouveau."
      bas={<Lien libelle="Retour à la connexion" onPress={() => router.replace('/connexion')} />}
    >
      {etape === 1 ? (
        <Champ
          key="email"
          libelle="Adresse e-mail du compte"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          value={email}
          onChangeText={setEmail}
          onSubmitEditing={soumettre}
        />
      ) : (
        <>
          <Info>{`Si un compte utilise ${email.trim()}, un code vient de partir. Pense aux spams.`}</Info>
          <Champ
            key="code"
            libelle="Code reçu par e-mail"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            aide="6 chiffres, valable 15 minutes."
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
          />
          <Champ
            libelle="Nouveau mot de passe"
            motDePasse
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={128}
            aide={<CriteresMotDePasse regles={reglesMotDePasse(password, contexte)} />}
            value={password}
            onChangeText={setPassword}
          />
          <Champ
            libelle="Confirme le nouveau mot de passe"
            motDePasse
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={128}
            value={confirmation}
            onChangeText={setConfirmation}
          />
        </>
      )}
      {erreur ? <Alerte>{erreur}</Alerte> : null}
      <Bouton
        libelle={enCours ? 'Envoi…' : etape === 1 ? 'Recevoir un code' : 'Changer mon mot de passe'}
        desactive={enCours}
        onPress={soumettre}
      />
      {etape === 2 ? (
        <Lien
          libelle={attente > 0 ? `Renvoyer le code (dans ${attente} s)` : 'Renvoyer le code'}
          desactive={attente > 0 || enCours}
          onPress={() => void envoyerCode()}
        />
      ) : null}
    </EcranAuth>
  )
}
