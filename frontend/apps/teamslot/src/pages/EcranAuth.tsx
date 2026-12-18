import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Logo from '@teamslot/ui/ui/Logo'

/**
 * Cadre des écrans Connexion et Inscription : le formulaire à gauche sur le vert nuit, et à droite
 * (sur ordinateur) une photo de terrains de five sous les projecteurs, prise par l'équipe (voir README).
 * Image légère (webp, sans métadonnées), pas de 3D : on vient pour se connecter.
 */
export default function EcranAuth({
  titre,
  sousTitre,
  children,
  bas,
}: {
  titre: string
  sousTitre: string
  children: ReactNode
  bas: ReactNode
}) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,34rem)_1fr]">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <Logo />
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-4xl leading-tight font-extrabold tracking-tight text-papier">{titre}</h1>
          <p className="mt-2 text-sauge">{sousTitre}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-sauge">{bas}</p>
        </main>
        <Link to="/" className="lien-secondaire self-start text-sm">
          Retour à l'accueil
        </Link>
      </div>
      <div aria-hidden="true" className="relative hidden overflow-hidden lg:block">
        <img
          src="/connexion/terrains-nuit.webp"
          alt=""
          className="absolute inset-0 size-full object-cover object-[32%_50%]"
        />
        <div className="absolute inset-0 bg-linear-to-r from-nuit to-transparent to-35%" />
      </div>
    </div>
  )
}
