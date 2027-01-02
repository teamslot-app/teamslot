import { Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth, { RequireGerant } from './auth/RequireAuth'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import Connexion from './pages/Connexion'
import Creneaux from './pages/Creneaux'
import Inscription from './pages/Inscription'
import InscrireMonTerrain from './pages/InscrireMonTerrain'
import Layout from './pages/Layout'
import MonTerrain from './pages/MonTerrain'
import Reservations from './pages/Reservations'
import MotDePasseOublie from './pages/MotDePasseOublie'
import VerificationEmail from './pages/VerificationEmail'

/** « / » : connexion si personne n'est connecté, espace gérant si le jeton porte VENUE_MANAGER, sinon le dossier. */
function Aiguillage() {
  const { estConnecte, role } = useAuth()
  if (!estConnecte) return <Navigate to="/connexion" replace />
  return <Navigate to={role === 'VENUE_MANAGER' ? '/mon-terrain' : '/inscrire-mon-terrain'} replace />
}

/** SCRUM-140 — plateforme propriétaire : même backend et mêmes comptes que la plateforme joueur. */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Aiguillage />} />
      <Route path="/connexion" element={<Connexion />} />
      <Route path="/inscription" element={<Inscription />} />
      <Route path="/verification" element={<VerificationEmail />} />
      <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
      <Route
        path="/inscrire-mon-terrain"
        element={
          <RequireAuth>
            <InscrireMonTerrain />
          </RequireAuth>
        }
      />
      <Route
        element={
          <RequireAuth>
            <RequireGerant>
              <Layout />
            </RequireGerant>
          </RequireAuth>
        }
      >
        {/* SCRUM-141 : les écrans de l'espace gérant (le serveur vérifie aussi le rôle et le propriétaire). */}
        <Route path="/mon-terrain" element={<MonTerrain />} />
        <Route path="/creneaux" element={<Creneaux />} />
        <Route path="/reservations" element={<Reservations />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
