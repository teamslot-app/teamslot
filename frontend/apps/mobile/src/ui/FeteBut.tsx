import { useEffect, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native'

import { couleurs, polices } from '../theme/jetons'

const DUREE = 1600

/** Faux si le joueur a demandé de réduire les animations dans les réglages du téléphone. */
export async function animationsPermises(): Promise<boolean> {
  try {
    return !(await AccessibilityInfo.isReduceMotionEnabled())
  } catch {
    return false
  }
}

/**
 * « BUT ! » quand le match est réglé, comme sur le web : le ballon file dans le filet, puis « BUT ! » apparaît et
 * s'efface. Purement décorative : cachée aux lecteurs d'écran (la confirmation reste dans le texte de l'écran),
 * elle ne bloque aucun appui, et l'appelant ne l'affiche pas si les animations sont réduites.
 */
export function FeteBut({ surFin }: { surFin: () => void }) {
  const [t] = useState(() => new Animated.Value(0))

  useEffect(() => {
    const animation = Animated.timing(t, {
      toValue: 1,
      duration: DUREE,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    animation.start(() => surFin())
    return () => animation.stop()
  }, [t, surFin])

  const ballon = {
    transform: [
      { translateY: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [320, 0, 0] }) },
      { scale: t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1.4, 0.8, 0.8] }) },
    ],
  }
  const texte = {
    opacity: t.interpolate({ inputRange: [0, 0.4, 0.5, 0.85, 1], outputRange: [0, 0, 1, 1, 0] }),
    transform: [
      {
        scale: t.interpolate({
          inputRange: [0.4, 0.55],
          outputRange: [0.6, 1],
          extrapolate: 'clamp',
        }),
      },
    ],
  }
  const fond = {
    opacity: t.interpolate({ inputRange: [0, 0.4, 0.5, 1], outputRange: [0, 0, 0.25, 0] }),
  }

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="fete-but"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.eclair, fond]} />
      <View style={styles.centre}>
        <View style={styles.filet} />
        <Animated.Text style={[styles.ballon, ballon]}>⚽</Animated.Text>
        <Animated.View style={texte}>
          <Text style={styles.but}>BUT !</Text>
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  eclair: { backgroundColor: couleurs.citron },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  filet: {
    width: 220,
    height: 130,
    borderWidth: 5,
    borderBottomWidth: 0,
    borderColor: couleurs.papier,
  },
  ballon: { position: 'absolute', fontSize: 48 },
  but: { marginTop: 24, color: couleurs.citron, fontFamily: polices.titre, fontSize: 80 },
})
