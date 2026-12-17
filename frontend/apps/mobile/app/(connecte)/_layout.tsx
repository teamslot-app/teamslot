import { Redirect, Stack } from 'expo-router'

import { useEstConnecte } from '../../src/auth/useSession'
import { couleurs } from '../../src/theme/jetons'

/**
 * Groupe des écrans réservés aux joueurs connectés : sans session, retour à la connexion. C'est un confort
 * d'affichage : le serveur reste juge de chaque accès (401 sans jeton valide).
 */
export default function GroupeConnecte() {
  const estConnecte = useEstConnecte()
  if (!estConnecte) return <Redirect href="/connexion" />
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.nuit } }}
    />
  )
}
