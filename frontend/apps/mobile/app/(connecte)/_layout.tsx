import { Redirect } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import type { ColorValue } from 'react-native'

import { useEstConnecte } from '../../src/auth/useSession'
import { fonctions } from '../../src/fonctions'
import { couleurs, polices } from '../../src/theme/jetons'
import { IconeOnglet, type NomIcone } from '../../src/ui/IconeOnglet'

const repere = (nom: NomIcone) =>
  function Repere({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <IconeOnglet nom={nom} color={color} focused={focused} />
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
        tabBarStyle: { backgroundColor: couleurs.nuitClaire, borderTopColor: couleurs.ligne },
        tabBarActiveTintColor: couleurs.citron,
        tabBarInactiveTintColor: couleurs.sauge,
        tabBarLabelStyle: { fontFamily: polices.texteGras, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="terrains" options={{ title: 'Terrains', tabBarIcon: repere('terrain') }} />
      <Tabs.Screen
        name="matchs-ouverts"
        options={{ title: 'Matchs ouverts', tabBarLabel: 'Ouverts', tabBarIcon: repere('ouverts') }}
      />
      <Tabs.Screen name="matchs" options={{ title: 'Mes matchs', tabBarIcon: repere('matchs') }} />
      <Tabs.Screen
        name="equipes"
        options={{
          title: 'Équipes',
          tabBarIcon: repere('equipes'),
          href: fonctions.equipes ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Notifications',
          tabBarLabel: 'Notifs',
          tabBarIcon: repere('notifications'),
        }}
      />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: repere('profil') }} />
    </Tabs>
  )
}
