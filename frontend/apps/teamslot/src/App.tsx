import { Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from './auth/RequireAuth'
import Accueil from './pages/Accueil'
import AdminDossier from './pages/AdminDossier'
import AdminDossiers from './pages/AdminDossiers'
import Connexion from './pages/Connexion'
import { Conversations, Discussion } from './pages/Discussions'
import Creneaux from './pages/Creneaux'
import Inscription from './pages/Inscription'
import Layout from './pages/Layout'
import Equipes from './pages/Equipes'
import MatchsOuverts from './pages/MatchsOuverts'
import MesMatchs from './pages/MesMatchs'
import Notifications from './pages/Notifications'
import PageMatch from './pages/PageMatch'
import Profil from './pages/Profil'
import Reservation from './pages/Reservation'
import Recherche from './pages/Recherche'
import Terrains from './pages/Terrains'
import MotDePasseOublie from './pages/MotDePasseOublie'
import VerificationEmail from './pages/VerificationEmail'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Accueil />} />
      <Route path="/connexion" element={<Connexion />} />
      <Route path="/inscription" element={<Inscription />} />
      <Route path="/verification" element={<VerificationEmail />} />
      <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
      {import.meta.env.VITE_SEARCH_ENABLED === "true" && <Route path="/recherche" element={<Recherche />} />}
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="/terrains" element={<Terrains />} />
        <Route path="/terrains/:venueId" element={<Creneaux />} />
        <Route path="/terrains/:venueId/creneaux/:slotId" element={<Reservation />} />
        {/* SCRUM-154 : la seconde moitié des pages de apps/web, à l'apparence Figma */}
        <Route path="/matchs-ouverts" element={<MatchsOuverts />} />
        <Route path="/mes-matchs" element={<MesMatchs />} />
        {import.meta.env.VITE_TEAMS_ENABLED === "true" && <Route path="/equipes" element={<Equipes />} />}
        <Route path="/matchs/:matchId" element={<PageMatch />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/profil" element={<Profil />} />
        {/* SCRUM-162 : juger les dossiers de terrain (rôle ADMIN ; le serveur répond 403 aux autres comptes) */}
        <Route path="/admin" element={<AdminDossiers />} />
        <Route path="/admin/dossiers/:id" element={<AdminDossier />} />
        {import.meta.env.VITE_CHAT_ENABLED === 'true' && (
          <>
            <Route path="/discussions" element={<Conversations />} />
            <Route path="/discussions/:matchId" element={<Discussion />} />
          </>
        )}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
