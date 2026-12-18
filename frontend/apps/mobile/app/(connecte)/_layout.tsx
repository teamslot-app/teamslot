import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { Text, type ColorValue } from 'react-native'

import { useEstConnecte } from '../../src/auth/useSession'
import { couleurs, polices } from '../../src/theme/jetons'

/** Petit repère au-dessus du nom de l'onglet, caché aux lecteurs d'écran (le nom suffit). */
const repere = (signe: string) =>
  function Repere({ color }: { color: ColorValue }) {
    return (
      <Text
        accessible={false}
        importantForAccessibility="no"
        style={{ color, fontFamily: polices.titre, fontSize: 18 }}
      >
        {signe}
      </Text>
    )
  }

/**
 * Écrans réservés aux joueurs connectés, en six onglets : sans session, retour à la connexion. C'est un confort
 * d'affichage : le serveur reste juge de chaque accès (401 sans jeton valide).
 */
export default function GroupeConnecte() {
  const estConnecte = useEstConnecte()
  if (!estConnecte) return <Redirect href="/connexion" />
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: couleurs.nuit },
        tabBarStyle: { backgroundColor: couleurs.nuitClaire, borderTopColor: couleurs.nuitClaire },
        tabBarActiveTintColor: couleurs.citron,
        tabBarInactiveTintColor: couleurs.sauge,
        tabBarLabelStyle: { fontFamily: polices.texteGras, fontSize: 12 },
      }}
    >
      <Tabs.Screen name="terrains" options={{ title: 'Terrains', tabBarIcon: repere('▦') }} />
      <Tabs.Screen
        name="matchs-ouverts"
        options={{ title: 'Matchs ouverts', tabBarLabel: 'Ouverts', tabBarIcon: repere('+') }}
      />
      <Tabs.Screen name="matchs" options={{ title: 'Mes matchs', tabBarIcon: repere('◷') }} />
      <Tabs.Screen name="equipes" options={{ title: 'Équipes', tabBarIcon: repere('◆') }} />
      <Tabs.Screen
        name="notifications"
        options={{ title: 'Notifications', tabBarLabel: 'Notifs', tabBarIcon: repere('!') }}
      />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: repere('●') }} />
    </Tabs>
  )
}
