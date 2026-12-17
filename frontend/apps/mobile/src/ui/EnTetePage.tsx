import { StyleSheet, Text, View } from 'react-native'

import { couleurs, polices } from '../theme/jetons'
import { Texte, Titre } from './Texte'

type Props = {
  /** Petite ligne au-dessus du titre (étape du parcours, rubrique). */
  surtitre: string
  titre: string
  /** Phrase sous le titre. */
  accroche: string
}

/** En-tête des pages, style « tableau d'affichage » du web : trait citron + surtitre, grand titre, accroche. */
export function EnTetePage({ surtitre, titre, accroche }: Props) {
  return (
    <View style={styles.entete}>
      <View style={styles.surtitre}>
        <View style={styles.trait} />
        <Text style={styles.surtitreTexte}>{surtitre}</Text>
      </View>
      <Titre style={styles.titre}>{titre}</Titre>
      <Texte style={styles.accroche}>{accroche}</Texte>
    </View>
  )
}

const styles = StyleSheet.create({
  entete: { paddingBottom: 32, borderBottomWidth: 1, borderBottomColor: couleurs.nuitClaire },
  surtitre: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  trait: { width: 32, height: 2, backgroundColor: couleurs.citron },
  surtitreTexte: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
  titre: { marginTop: 16 },
  accroche: { marginTop: 12, fontSize: 18, lineHeight: 26 },
})
