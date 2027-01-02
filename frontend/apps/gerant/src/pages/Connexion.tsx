import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import FormulaireConnexion from '@teamslot/ui/FormulaireConnexion'
import EcranAuth from './EcranAuth'

export default function Connexion() {
  const { estConnecte } = useAuth()
  if (estConnecte) return <Navigate to="/" replace />

  return (
    <EcranAuth
      titre="Connexion"
      sousTitre="Gère ton terrain, tes créneaux et tes réservations."
      bas={
        <>
          <Link to="/mot-de-passe-oublie" className="lien-brassard mb-3">
            Mot de passe oublié ?
          </Link>
          <br />
          Tu proposes un terrain ?{' '}
          <Link to="/inscription" className="lien-brassard">
            Inscrire mon terrain
          </Link>
        </>
      }
    >
      <FormulaireConnexion classeBouton="brassard" />
    </EcranAuth>
  )
}
