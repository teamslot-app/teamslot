import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import FormulaireConnexion from '@teamslot/ui/FormulaireConnexion'
import EcranAuth from './EcranAuth'

/** Page à rouvrir après la connexion (posée par RequireAuth) : un chemin interne seulement, jamais une autre origine. */
function pageDeRetour(etat: unknown): string {
  const depuis = (etat as { depuis?: unknown } | null)?.depuis
  return typeof depuis === 'string' && depuis.startsWith('/') && !depuis.startsWith('//') ? depuis : '/terrains'
}

export default function Connexion() {
  const { estConnecte } = useAuth()
  const { state } = useLocation()
  if (estConnecte) return <Navigate to={pageDeRetour(state)} replace />

  return (
    <EcranAuth
      titre="Connexion"
      sousTitre="Content de te revoir sur le terrain."
      bas={
        <>
          <Link to="/mot-de-passe-oublie" className="lien-secondaire mb-3">
            Mot de passe oublié ?
          </Link>
          <br />
          Pas encore de compte ?{' '}
          <Link to="/inscription" className="lien-secondaire">
            Créer un compte
          </Link>
        </>
      }
    >
      <FormulaireConnexion classeBouton="bouton-principal" />
    </EcranAuth>
  )
}
