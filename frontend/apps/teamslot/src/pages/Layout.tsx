import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { lireNotifications } from '../matchs/notifications'
import FondVivant from '../ui/FondVivant'
import Logo from '../ui/Logo'

const lien = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center font-semibold ${isActive ? 'text-papier underline decoration-citron decoration-3 underline-offset-8' : 'text-sauge hover:text-papier'}`

/**
 * Cadre des pages réservées aux utilisateurs connectés. SCRUM-154 : Mes matchs, Profil et la cloche des
 * notifications (nombre de non lues, relu à chaque changement de page ; pas d'appel en boucle).
 */
export default function Layout() {
  const { seDeconnecter } = useAuth()
  const { pathname } = useLocation()
  const [nonLues, setNonLues] = useState(0)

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
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-3 sm:px-8">
          <Logo />
          <nav aria-label="Navigation principale" className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <NavLink to="/terrains" className={lien}>
              Terrains
            </NavLink>
            <NavLink to="/matchs-ouverts" className={lien}>
              Matchs ouverts
            </NavLink>
            <NavLink to="/mes-matchs" className={lien}>
              Mes matchs
            </NavLink>
            <NavLink to="/profil" className={lien}>
              Profil
            </NavLink>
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
