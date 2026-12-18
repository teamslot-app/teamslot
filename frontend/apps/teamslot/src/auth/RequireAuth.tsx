import type { ReactElement } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@teamslot/ui/auth/useAuth'

/**
 * Page réservée aux utilisateurs connectés : sinon, retour à l'écran de connexion, qui ramène ensuite à la page
 * demandée. Les jetons ne vivent qu'en mémoire : après un aller-retour hors du site (page Stripe) ou un
 * rechargement, il faut se reconnecter, mais on retombe sur la même page (ex. fiche du match, ?paiement=ok).
 */
export default function RequireAuth({ children }: { children: ReactElement }) {
  const { estConnecte } = useAuth()
  const { pathname, search } = useLocation()
  return estConnecte ? children : <Navigate to="/connexion" replace state={{ depuis: pathname + search }} />
}
