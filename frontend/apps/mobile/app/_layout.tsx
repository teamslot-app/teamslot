import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  useFonts,
} from '@expo-google-fonts/dm-sans'
import { Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope'
import { SplashScreen, Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'

import { apiUrl, ConfigurationInvalide } from '../src/config'
import { couleurs } from '../src/theme/jetons'
import { Alerte } from '../src/ui/Alerte'
import { Titre } from '../src/ui/Texte'

// L'écran de démarrage (ballon citron) reste affiché tant que les polices ne sont pas prêtes.
SplashScreen.preventAutoHideAsync()

/** Vérifie l'adresse de la passerelle au démarrage : une adresse http non locale est refusée (ADR-020). */
function erreurDeConfiguration(): string | null {
  try {
    apiUrl()
    return null
  } catch (erreur) {
    if (erreur instanceof ConfigurationInvalide) return erreur.message
    throw erreur
  }
}

export default function Racine() {
  const [policesPretes, erreurPolices] = useFonts({
    Manrope_700Bold,
    Manrope_800ExtraBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
  })
  const pret = policesPretes || erreurPolices !== null

  useEffect(() => {
    if (pret) SplashScreen.hideAsync()
  }, [pret])

  if (!pret) return null

  const erreurConfig = erreurDeConfiguration()
  if (erreurConfig) {
    return (
      <View style={styles.erreur}>
        <StatusBar style="light" />
        <Titre adjustsFontSizeToFit numberOfLines={1}>
          Configuration
        </Titre>
        <Alerte>{erreurConfig}</Alerte>
      </View>
    )
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: couleurs.nuit },
        }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  erreur: {
    flex: 1,
    justifyContent: 'center',
    gap: 24,
    padding: 24,
    backgroundColor: couleurs.nuit,
  },
})
