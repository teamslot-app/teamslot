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
  entete: { paddingBottom: 24, borderBottomWidth: 1, borderBottomColor: couleurs.ligne },
  surtitre: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  trait: { width: 24, height: 3, backgroundColor: couleurs.citron },
  surtitreTexte: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 11,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  titre: { marginTop: 12 },
  accroche: { marginTop: 8, fontSize: 15, lineHeight: 22 },
})
