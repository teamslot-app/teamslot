import { router } from 'expo-router'
import { useEffect, useState } from 'react'

import { ErreurAuth, renvoyerCode, verifierEmail } from '../src/auth/actions'
import { deposer, lire } from '../src/auth/passage'
import { Alerte } from '../src/ui/Alerte'
import { Bouton } from '../src/ui/Bouton'
import { Champ } from '../src/ui/Champ'
import { EcranAuth } from '../src/ui/EcranAuth'
import { Info } from '../src/ui/Info'
import { Lien } from '../src/ui/Lien'

/** Délai entre deux renvois, comme la limite du serveur (1 par minute). */
const ATTENTE_RENVOI_S = 60

/**
 * SCRUM-135 — saisie du code à 6 chiffres reçu par e-mail, comme la page VerificationEmail du web. On y arrive après
 * l'inscription (e-mail déjà connu) ou après une connexion refusée (e-mail non vérifié : on demande l'e-mail).
 */
export default function Verification() {
  const [depart] = useState(lire)
  const [email, setEmail] = useState(depart.email ?? '')
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(
    depart.email ? `On t’a envoyé un code à 6 chiffres à ${depart.email}.` : null,
  )
  const [enCours, setEnCours] = useState(false)
  const [attente, setAttente] = useState(depart.email ? ATTENTE_RENVOI_S : 0)

  useEffect(() => {
    if (attente <= 0) return
    const minuterie = setTimeout(() => setAttente((s) => s - 1), 1000)
    return () => clearTimeout(minuterie)
  }, [attente])

  async function soumettre() {
    if (enCours) return
    setErreur(null)
    if (!/^\d{6}$/.test(code)) {
      setErreur('Le code fait 6 chiffres.')
      return
    }
    setEnCours(true)
    try {
      await verifierEmail(email.trim(), code)
      deposer({ info: 'Ton e-mail est vérifié. Tu peux te connecter.' })
      router.replace('/connexion')
    } catch (err) {
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
      setCode('')
    } finally {
      setEnCours(false)
    }
  }

  async function renvoyer() {
    setErreur(null)
    setInfo(null)
    if (!email.trim()) {
      setErreur('Indique ton adresse e-mail pour recevoir un nouveau code.')
      return
    }
    try {
      await renvoyerCode(email.trim())
      setInfo(
        'Si cette adresse attend une vérification, un nouveau code vient de partir. Pense aux spams.',
      )
      setAttente(ATTENTE_RENVOI_S)
    } catch (err) {
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
    }
  }

  return (
    <EcranAuth
      titre="Vérifie ton e-mail"
      sousTitre={
        depart.depuisConnexion
          ? 'Ton compte attend encore la vérification de ton e-mail.'
          : 'Dernière étape avant ton premier match.'
      }
      bas={<Lien libelle="Retour à la connexion" onPress={() => router.replace('/connexion')} />}
    >
      {!depart.email && (
        <Champ
          libelle="Adresse e-mail"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          value={email}
          onChangeText={setEmail}
        />
      )}
      <Champ
        libelle="Code reçu par e-mail"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        aide="6 chiffres, valable 15 minutes."
        value={code}
        onChangeText={(texte) => setCode(texte.replace(/\D/g, ''))}
      />
      {erreur ? <Alerte>{erreur}</Alerte> : null}
      {info ? <Info>{info}</Info> : null}
      <Bouton
        libelle={enCours ? 'Vérification…' : 'Vérifier'}
        desactive={enCours}
        onPress={soumettre}
      />
      <Lien
        libelle={attente > 0 ? `Renvoyer le code (dans ${attente} s)` : 'Renvoyer le code'}
        desactive={attente > 0}
        onPress={renvoyer}
      />
    </EcranAuth>
  )
}
