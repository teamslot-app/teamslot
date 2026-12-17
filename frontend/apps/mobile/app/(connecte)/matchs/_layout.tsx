import { Stack } from 'expo-router'

import { couleurs } from '../../../src/theme/jetons'

/** Pile d'écrans de l'onglet : le bouton retour d'Android revient à l'écran précédent. */
export default function Pile() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.nuit } }}
    />
  )
}
