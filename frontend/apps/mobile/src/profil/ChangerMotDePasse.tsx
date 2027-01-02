import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { changerMotDePasse, ErreurAuth } from '../auth/actions'
import { motDePasseValide, reglesMotDePasse, type Contexte } from '../motDePasse'
import { couleurs, polices } from '../theme/jetons'
import { Alerte } from '../ui/Alerte'
import { Bouton } from '../ui/Bouton'
import { Champ } from '../ui/Champ'
import { CriteresMotDePasse } from '../ui/CriteresMotDePasse'
import { Info } from '../ui/Info'
import { Lien } from '../ui/Lien'

/** Changer mon mot de passe, comme le web : l'actuel est exigé, les autres appareils sont déconnectés. */
export function ChangerMotDePasse({ contexte }: { contexte: Contexte }) {
  const [ouvert, setOuvert] = useState(false)
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [reussi, setReussi] = useState(false)
  const [enCours, setEnCours] = useState(false)

  function fermer() {
    setOuvert(false)
    setActuel('')
    setNouveau('')
    setConfirmation('')
    setErreur(null)
  }

  async function soumettre() {
    if (enCours) return
    setErreur(null)
    if (actuel === '') return setErreur('Entre ton mot de passe actuel.')
    if (!motDePasseValide(nouveau, contexte))
      return setErreur('Le nouveau mot de passe ne respecte pas encore toutes les règles.')
    if (nouveau !== confirmation)
      return setErreur('Les deux nouveaux mots de passe sont différents.')
    setEnCours(true)
    try {
      await changerMotDePasse(actuel, nouveau)
      fermer()
      setReussi(true)
    } catch (err) {
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <View style={styles.bloc}>
      <Text accessibilityRole="header" style={styles.titre}>
        Mot de passe
      </Text>
      {reussi ? (
        <Info>Mot de passe changé. Tes autres appareils devront se reconnecter.</Info>
      ) : null}
      {!ouvert ? (
        <Lien
          libelle="Changer mon mot de passe"
          onPress={() => {
            setOuvert(true)
            setReussi(false)
          }}
        />
      ) : (
        <>
          <Champ
            libelle="Mot de passe actuel"
            motDePasse
            autoComplete="current-password"
            textContentType="password"
            maxLength={128}
            value={actuel}
            onChangeText={setActuel}
          />
          <Champ
            libelle="Nouveau mot de passe"
            motDePasse
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={128}
            aide={<CriteresMotDePasse regles={reglesMotDePasse(nouveau, contexte)} />}
            value={nouveau}
            onChangeText={setNouveau}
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
          {erreur ? <Alerte>{erreur}</Alerte> : null}
          <Bouton
            libelle={enCours ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
            desactive={enCours}
            onPress={() => void soumettre()}
          />
          <Lien libelle="Annuler" onPress={fermer} />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  bloc: {
    marginTop: 32,
    gap: 14,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: couleurs.nuitClaire,
  },
  titre: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
})
