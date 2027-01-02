import { Image, StyleSheet, Text, View } from 'react-native'

import { couleurs, polices } from '../theme/jetons'
import { usePhoto } from './photos'

type Props = {
  id: string | undefined
  nom: string
  /** false : le joueur n'a pas de photo, aucun appel au serveur. */
  aUnePhoto?: boolean
  grand?: boolean
  version?: number
}

/** Photo du joueur, ou son initiale. Décoratif : son surnom est toujours écrit à côté. */
export function Avatar({ id, nom, aUnePhoto = false, grand = false, version }: Props) {
  const photo = usePhoto(id, aUnePhoto, version)
  const taille = grand ? styles.grand : styles.petit
  if (photo)
    return (
      <Image
        source={{ uri: photo }}
        accessible={false}
        testID="photo-joueur"
        style={[styles.cadre, taille]}
      />
    )
  return (
    <View style={[styles.cadre, taille]} importantForAccessibility="no-hide-descendants">
      <Text style={[styles.initiale, grand && styles.grandeInitiale]}>
        {nom.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  cadre: { alignItems: 'center', justifyContent: 'center', backgroundColor: couleurs.citron },
  petit: { width: 40, height: 40, borderRadius: 20 },
  grand: { width: 88, height: 88, borderRadius: 44 },
  initiale: { color: couleurs.encre, fontFamily: polices.titre, fontSize: 18 },
  grandeInitiale: { fontSize: 44 },
})
