import { Link } from 'react-router-dom'
import FormulaireMotDePasseOublie from '@teamslot/ui/FormulaireMotDePasseOublie'
import EcranAuth from './EcranAuth'

export default function MotDePasseOublie() {
  return (
    <EcranAuth
      titre="Mot de passe oublié"
      sousTitre="On t’envoie un code par e-mail pour en choisir un nouveau."
      bas={
        <Link to="/connexion" className="lien-secondaire">
          Retour à la connexion
        </Link>
      }
    >
      <FormulaireMotDePasseOublie classeBouton="bouton-principal" />
    </EcranAuth>
  )
}
