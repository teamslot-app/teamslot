import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../src/api'
import { session } from '../../src/auth/session'
import { couleurs } from '../../src/theme/jetons'
import { Alerte } from '../../src/ui/Alerte'
import { Bouton } from '../../src/ui/Bouton'
import { Chargement } from '../../src/ui/Chargement'
import { EnTetePage } from '../../src/ui/EnTetePage'

type Etat = { type: 'chargement' } | { type: 'pret'; surnom: string } | { type: 'erreur' }

/**
 * Profil provisoire : prouve que la session marche de bout en bout (GET /api/v1/users/me avec le jeton,
 * rafraîchi si besoin) et permet de se déconnecter. L'écran complet (modifier le surnom) viendra ensuite.
 */
export default function Profil() {
  const [etat, setEtat] = useState<Etat>({ type: 'chargement' })

  useEffect(() => {
    let actif = true
    api()
      .identity.GET('/api/v1/users/me')
      .then(({ data }) => {
        if (actif) setEtat(data ? { type: 'pret', surnom: data.displayName } : { type: 'erreur' })
      })
      .catch(() => actif && setEtat({ type: 'erreur' }))
    return () => {
      actif = false
    }
  }, [])

  if (etat.type === 'chargement') return <Chargement texte="Chargement du profil…" />

  return (
    <SafeAreaView style={styles.page}>
      <EnTetePage
        surtitre="Mon profil"
        titre={etat.type === 'pret' ? etat.surnom : 'Profil'}
        accroche="Tu es connecté à TeamSlot."
      />
      <View style={styles.actions}>
        {etat.type === 'erreur' ? (
          <Alerte>Impossible de charger ton profil. Réessaie dans un instant.</Alerte>
        ) : null}
        <Bouton libelle="Se déconnecter" variante="contour" onPress={() => session.fermer()} />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: couleurs.nuit },
  actions: { marginTop: 32, gap: 16 },
})
