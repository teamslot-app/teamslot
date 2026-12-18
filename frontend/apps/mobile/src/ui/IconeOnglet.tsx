import { StyleSheet, View, type ColorValue } from 'react-native'
import { couleurs } from '../theme/jetons'

export type NomIcone = 'terrain' | 'ouverts' | 'matchs' | 'equipes' | 'notifications' | 'profil'

export function IconeOnglet({
  nom,
  color,
  focused,
}: {
  nom: NomIcone
  color: ColorValue
  focused: boolean
}) {
  const contour = { borderColor: color }
  const plein = { backgroundColor: color }
  return (
    <View
      accessible={false}
      importantForAccessibility="no"
      style={[styles.zone, focused && styles.active]}
    >
      {nom === 'terrain' ? (
        <View style={[styles.terrain, contour]}>
          <View style={[styles.milieu, plein]} />
          <View style={[styles.rond, contour]} />
        </View>
      ) : nom === 'ouverts' ? (
        <View style={[styles.rondPlus, contour]}>
          <View style={[styles.plusH, plein]} />
          <View style={[styles.plusV, plein]} />
        </View>
      ) : nom === 'matchs' ? (
        <View style={[styles.calendrier, contour]}>
          <View style={[styles.calLigne, plein]} />
          <View style={[styles.calPoint, plein]} />
        </View>
      ) : nom === 'equipes' ? (
        <View style={styles.equipes}>
          <View style={[styles.membre, contour]} />
          <View style={[styles.membre, contour]} />
        </View>
      ) : nom === 'notifications' ? (
        <View style={styles.cloche}>
          <View style={[styles.clocheCorps, contour]} />
          <View style={[styles.clocheBas, plein]} />
          <View style={[styles.clochePoint, plein]} />
        </View>
      ) : (
        <View style={styles.profil}>
          <View style={[styles.tete, contour]} />
          <View style={[styles.epaules, contour]} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  zone: { width: 44, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  active: { backgroundColor: couleurs.gazon },
  terrain: {
    width: 23,
    height: 17,
    borderWidth: 1.7,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  milieu: { position: 'absolute', width: 1.5, height: '100%' },
  rond: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  rondPlus: {
    width: 21,
    height: 21,
    borderWidth: 1.8,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusH: { position: 'absolute', width: 10, height: 1.8, borderRadius: 1 },
  plusV: { position: 'absolute', height: 10, width: 1.8, borderRadius: 1 },
  calendrier: { height: 19, width: 21, borderWidth: 1.7, borderRadius: 4 },
  calLigne: { position: 'absolute', height: 1.5, left: 0, right: 0, top: 5 },
  calPoint: { width: 4, height: 4, borderRadius: 2, position: 'absolute', top: 9, left: 5 },
  equipes: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  membre: { width: 10, height: 10, borderWidth: 1.7, borderRadius: 5 },
  cloche: { width: 22, height: 21, alignItems: 'center' },
  clocheCorps: {
    width: 15,
    height: 15,
    borderWidth: 1.7,
    borderBottomWidth: 0,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
  },
  clocheBas: { width: 20, height: 1.6, borderRadius: 1 },
  clochePoint: { width: 4, height: 3, marginTop: 2, borderRadius: 2 },
  profil: { width: 22, height: 21, alignItems: 'center', gap: 2 },
  tete: { width: 9, height: 9, borderWidth: 1.7, borderRadius: 5 },
  epaules: {
    width: 19,
    height: 10,
    borderWidth: 1.7,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
})
