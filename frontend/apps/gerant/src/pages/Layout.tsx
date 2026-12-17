import { useId, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import FondVivant from '@teamslot/ui/ui/FondVivant'
import Logo from '../ui/Logo'

const lien = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center font-semibold ${isActive ? 'text-papier underline decoration-citron decoration-3 underline-offset-8' : 'text-sauge hover:text-papier'}`

/**
 * Cadre de l'espace gérant : Mon terrain, Créneaux, Réservations (SCRUM-141). Même cadre que la plateforme joueur :
 * fond animé, et sur téléphone la navigation se replie derrière « Menu ».
 */
export default function Layout() {
  const { seDeconnecter } = useAuth()
  const [menuOuvert, setMenuOuvert] = useState(false)
  const idMenu = useId()
  return (
    <div className="relative isolate min-h-svh">
      <FondVivant />
      <header className="border-b border-sauge/15 bg-nuit/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3 sm:px-8">
          <Logo />
          <button
            type="button"
            aria-expanded={menuOuvert}
            aria-controls={idMenu}
            onClick={() => setMenuOuvert((o) => !o)}
            className="order-2 ml-auto inline-flex min-h-11 items-center gap-2 font-semibold text-papier lg:hidden"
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
          <nav
            id={idMenu}
            aria-label="Navigation de l'espace gérant"
            onClick={() => setMenuOuvert(false)}
            className={`order-3 w-full flex-col border-t border-sauge/15 py-2 lg:order-2 lg:ml-auto lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-x-6 lg:border-0 lg:py-0 ${
              menuOuvert ? 'flex' : 'hidden'
            }`}
          >
            <NavLink to="/mon-terrain" className={lien}>
              Mon terrain
            </NavLink>
            <NavLink to="/creneaux" className={lien}>
              Créneaux
            </NavLink>
            <NavLink to="/reservations" className={lien}>
              Réservations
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
    </div>
  )
}
