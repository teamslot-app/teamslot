import { usePhoto } from './photos'

type Props = {
  id: string | undefined
  nom: string
  /** false : le joueur n'a pas de photo, aucun appel au serveur. */
  aUnePhoto?: boolean
  grand?: boolean
  version?: number
}

/** Photo du joueur, ou son initiale. Décoratif : son surnom est toujours écrit à côté. */
export default function Avatar({ id, nom, aUnePhoto = false, grand = false, version }: Props) {
  const photo = usePhoto(id, aUnePhoto, version)
  const taille = grand ? 'size-24 text-5xl' : 'size-10 text-lg'
  if (photo) return <img src={photo} alt="" className={`${taille} shrink-0 object-cover`} />
  return (
    <span
      aria-hidden="true"
      className={`${taille} flex shrink-0 items-center justify-center bg-citron font-titre font-extrabold text-encre`}
    >
      {nom.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
