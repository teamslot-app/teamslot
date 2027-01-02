import { Redirect, router } from 'expo-router'
import { useState } from 'react'

import { ErreurAuth, ErreurEmailNonVerifie, seConnecter } from '../src/auth/actions'
import { deposer, lire, vider } from '../src/auth/passage'
import { useEstConnecte } from '../src/auth/useSession'
import { versInternational } from '../src/telephone'
import { Alerte } from '../src/ui/Alerte'
import { Bouton } from '../src/ui/Bouton'
import { Champ } from '../src/ui/Champ'
import { EcranAuth } from '../src/ui/EcranAuth'
import { Info } from '../src/ui/Info'
import { Lien } from '../src/ui/Lien'
import { Texte } from '../src/ui/Texte'

/** Même logique que la page Connexion du web : un seul message d'erreur, qui ne dit pas si le compte existe. */
export default function Connexion() {
  const estConnecte = useEstConnecte()
  const [info] = useState(() => lire().info ?? null)
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  if (estConnecte) return <Redirect href="/terrains" />

  async function soumettre() {
    if (enCours) return
    setErreur(null)
    setEnCours(true)
    try {
      await seConnecter(versInternational(phone), password)
      vider()
    } catch (err) {
      if (err instanceof ErreurEmailNonVerifie) {
        deposer({ depuisConnexion: true })
        router.push('/verification')
        return
      }
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
      setPassword('')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <EcranAuth
      titre="Connexion"
      sousTitre="Content de te revoir sur le terrain."
      bas={
        <>
          <Lien
            libelle="Mot de passe oublié ?"
            onPress={() => router.push('/mot-de-passe-oublie')}
          />
          <Texte>Pas encore de compte ?</Texte>
          <Lien libelle="Créer un compte" onPress={() => router.replace('/inscription')} />
        </>
      }
    >
      <Champ
        libelle="Téléphone"
        keyboardType="phone-pad"
        autoComplete="username"
        textContentType="username"
        placeholder="06 12 34 56 78"
        value={phone}
        onChangeText={setPhone}
      />
      <Champ
        libelle="Mot de passe"
        motDePasse
        autoComplete="current-password"
        textContentType="password"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={soumettre}
      />
      {info && !erreur ? <Info>{info}</Info> : null}
      {erreur ? <Alerte>{erreur}</Alerte> : null}
      <Bouton
        libelle={enCours ? 'Connexion…' : 'Se connecter'}
        desactive={enCours}
        onPress={soumettre}
      />
    </EcranAuth>
  )
}
