import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import FormulaireConnexion from '@teamslot/ui/FormulaireConnexion'
import EcranAuth from './EcranAuth'

export default function Connexion() {
  const { estConnecte } = useAuth()
  if (estConnecte) return <Navigate to="/terrains" replace />

  return (
    <EcranAuth
      titre="Connexion"
      sousTitre="Content de te revoir sur le terrain."
      bas={
        <>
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
