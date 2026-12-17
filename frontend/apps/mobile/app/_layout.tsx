import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'

import { couleurs } from '../src/theme/jetons'

export default function Racine() {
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
