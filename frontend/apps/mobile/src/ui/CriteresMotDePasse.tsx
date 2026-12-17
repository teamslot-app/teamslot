import { StyleSheet, Text, View } from 'react-native'

import type { Regle } from '../motDePasse'
import { couleurs, polices } from '../theme/jetons'

/** Règles du mot de passe, cochées au fur et à mesure. Repère + texte : pas la couleur seule. */
export function CriteresMotDePasse({ regles }: { regles: Regle[] }) {
  return (
    <View style={styles.liste}>
      {regles.map((r) => (
        <View
          key={r.id}
          accessible
          accessibilityLabel={`${r.libelle} : ${r.respectee ? 'respecté' : 'pas encore'}`}
          style={styles.ligne}
        >
          <Text style={[styles.repere, r.respectee && styles.ok]}>{r.respectee ? '✓' : '○'}</Text>
          <Text style={[styles.texte, r.respectee && styles.ok]}>{r.libelle}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  liste: { gap: 4 },
  ligne: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  repere: { width: 16, color: couleurs.sauge, fontFamily: polices.texteGras, fontSize: 14 },
  texte: {
    flex: 1,
    color: couleurs.sauge,
    fontFamily: polices.texte,
    fontSize: 14,
    lineHeight: 20,
  },
  ok: { color: couleurs.craie },
})
