import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode; surErreur: () => void }
type Etat = { plante: boolean }

/**
 * Limite d'erreur (error boundary) autour de la sphère 3D. Si three.js plante (vieux navigateur, pilote de la carte
 * graphique, morceau de code qui ne se télécharge pas), seule la sphère disparaît : surErreur() fait passer l'accueil
 * en mode « sans 3D » (sphère CSS fixe, pas d'écran d'ouverture). Avant ce garde-fou, la page entière devenait noire.
 * React n'offre ce mécanisme qu'avec une classe (getDerivedStateFromError, componentDidCatch).
 */
export default class GardeFou3D extends Component<Props, Etat> {
  state: Etat = { plante: false }

  static getDerivedStateFromError(): Etat {
    return { plante: true }
  }

  componentDidCatch(erreur: Error, info: ErrorInfo) {
    // Message technique seulement (aucune donnée de l'utilisateur) : utile pour comprendre un plantage signalé
    console.warn('Sphère 3D désactivée après une erreur :', erreur.message, info.componentStack?.split('\n')[1]?.trim())
    this.props.surErreur()
  }

  render() {
    return this.state.plante ? null : this.props.children
  }
}
