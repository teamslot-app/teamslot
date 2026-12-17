import { useEffect, useId, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useEstAdmin } from '../auth/role'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import { lireNotifications } from '../matchs/notifications'
import FondVivant from '@teamslot/ui/ui/FondVivant'
import Logo from '@teamslot/ui/ui/Logo'

const lien = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center font-semibold ${isActive ? 'text-papier underline decoration-citron decoration-3 underline-offset-8' : 'text-sauge hover:text-papier'}`

/**
 * Cadre des pages réservées aux utilisateurs connectés. SCRUM-154 : Mes matchs, Profil et la cloche des
 * notifications (nombre de non lues, relu à chaque changement de page ; pas d'appel en boucle).
 */
export default function Layout() {
  const { seDeconnecter } = useAuth()
  // SCRUM-162 : lien « Administration » seulement pour un jeton ADMIN (affichage ; le serveur décide de l'accès)
  const admin = useEstAdmin()
  const { pathname } = useLocation()
  const [nonLues, setNonLues] = useState(0)
  // Sur téléphone, la navigation se replie derrière un bouton « Menu » (sur ordinateur, elle est toujours affichée).
  const [menuOuvert, setMenuOuvert] = useState(false)
  const idMenu = useId()

  useEffect(() => {
    let annule = false
    lireNotifications().then((liste) => {
      if (!annule) setNonLues(liste ? liste.filter((n) => !n.readAt).length : 0)
    })
    return () => {
      annule = true
    }
  }, [pathname])

  return (
    <div className="relative isolate min-h-svh">
      <FondVivant />
      <header className="border-b border-sauge/15 bg-nuit/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3 sm:px-8">
          <Logo />
          <div className="order-2 ml-auto flex items-center gap-4 lg:order-3 lg:ml-0">
            <NavLink
              to="/notifications"
              className={lien}
              aria-label={nonLues > 0 ? `Notifications, ${nonLues} non lue${nonLues > 1 ? 's' : ''}` : 'Notifications'}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="2">
                <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" strokeLinejoin="round" />
                <path d="M10 20a2 2 0 0 0 4 0" strokeLinecap="round" />
              </svg>
              {nonLues > 0 && (
                <span aria-hidden="true" className="ml-1 rounded-full bg-citron px-1.5 text-xs font-bold text-encre">
                  {nonLues > 9 ? '9+' : nonLues}
                </span>
              )}
            </NavLink>
            <button
              type="button"
              aria-expanded={menuOuvert}
              aria-controls={idMenu}
              onClick={() => setMenuOuvert((o) => !o)}
              className="inline-flex min-h-11 items-center gap-2 font-semibold text-papier lg:hidden"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="2">
                {menuOuvert ? (
                  <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
                )}
              </svg>
              Menu
            </button>
          </div>
          <nav
            id={idMenu}
            aria-label="Navigation principale"
            onClick={() => setMenuOuvert(false)}
            className={`order-3 w-full flex-col border-t border-sauge/15 py-2 lg:order-2 lg:ml-auto lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-x-6 lg:border-0 lg:py-0 ${
              menuOuvert ? 'flex' : 'hidden'
            }`}
          >
            {import.meta.env.VITE_SEARCH_ENABLED === "true" && <NavLink to="/recherche" className={lien}>Recherche</NavLink>}
            <NavLink to="/terrains" className={lien}>
              Terrains
            </NavLink>
            <NavLink to="/matchs-ouverts" className={lien}>
              Matchs ouverts
            </NavLink>
            {import.meta.env.VITE_CHAT_ENABLED === 'true' && <NavLink to="/discussions" className={lien}>Discussions</NavLink>}
            <NavLink to="/mes-matchs" className={lien}>
              Mes matchs
            </NavLink>
            {import.meta.env.VITE_TEAMS_ENABLED === "true" && <NavLink to="/equipes" className={lien}>Équipes</NavLink>}
            <NavLink to="/profil" className={lien}>
              Profil
            </NavLink>
            {admin && (
              <NavLink to="/admin" className={lien}>
                Administration
              </NavLink>
            )}
            <button
              type="button"
              onClick={seDeconnecter}
              className="inline-flex min-h-11 items-center font-semibold text-sauge hover:text-papier"
            >
              Se déconnecter
            </button>
          </nav>
        </div>
      </header>
      <Outlet />
      <p className="sr-only">
        <Link to="/">Accueil</Link>
      </p>
    </div>
  )
}
