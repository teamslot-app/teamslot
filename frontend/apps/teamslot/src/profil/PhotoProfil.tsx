import { useRef, useState, type ChangeEvent } from 'react'
import { api } from '@teamslot/ui/api'
import Alerte from '@teamslot/ui/ui/Alerte'
import Info from '@teamslot/ui/ui/Info'
import Avatar from '../joueurs/Avatar'
import { oublierPhoto, PhotoRefusee, preparerPhoto, TYPES_PHOTO, usePhoto } from '../joueurs/photos'

type Etat = { type: 'repos' } | { type: 'envoi' } | { type: 'ok'; message: string } | { type: 'erreur'; message: string }

/** Ma photo de profil : ajouter, remplacer, supprimer. Visible par les autres joueurs, comme le surnom. */
export default function PhotoProfil({ id, nom }: { id: string; nom: string }) {
  const [version, setVersion] = useState(0)
  const [etat, setEtat] = useState<Etat>({ type: 'repos' })
  const fichier = useRef<HTMLInputElement>(null)
  const aUnePhoto = usePhoto(id, true, version) !== null

  async function enregistrer(appel: () => Promise<{ response: Response; error?: unknown }>, message: string) {
    setEtat({ type: 'envoi' })
    try {
      const { response, error } = await appel()
      if (!response.ok) {
        const detail = (error as { detail?: unknown } | undefined)?.detail
        setEtat({
          type: 'erreur',
          message:
            response.status === 400 && typeof detail === 'string' ? detail : 'Photo non enregistrée. Réessaie dans un instant.',
        })
        return
      }
      oublierPhoto(id)
      setVersion((v) => v + 1)
      setEtat({ type: 'ok', message })
    } catch (e) {
      setEtat({
        type: 'erreur',
        message: e instanceof PhotoRefusee ? e.message : 'Photo non enregistrée. Réessaie dans un instant.',
      })
    }
  }

  function choisir(e: ChangeEvent<HTMLInputElement>) {
    const choisie = e.target.files?.[0]
    e.target.value = '' // pouvoir choisir deux fois le même fichier
    if (!choisie) return
    void enregistrer(
      async () => api.identity.PUT('/api/v1/users/me/photo', { body: { image: await preparerPhoto(choisie) } }),
      'Photo enregistrée.',
    )
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <Avatar id={id} nom={nom} aUnePhoto grand version={version} />
      <input
        ref={fichier}
        type="file"
        accept={TYPES_PHOTO.join(',')}
        aria-label="Choisir une photo de profil"
        tabIndex={-1}
        className="sr-only"
        onChange={choisir}
      />
      <div className="flex flex-wrap gap-x-5">
        <button type="button" disabled={etat.type === 'envoi'} className="lien-secondaire" onClick={() => fichier.current?.click()}>
          {etat.type === 'envoi' ? 'Envoi…' : aUnePhoto ? 'Changer la photo' : 'Ajouter une photo'}
        </button>
        {aUnePhoto && (
          <button
            type="button"
            disabled={etat.type === 'envoi'}
            className="lien-secondaire"
            onClick={() => void enregistrer(() => api.identity.DELETE('/api/v1/users/me/photo'), 'Photo supprimée.')}
          >
            Supprimer la photo
          </button>
        )}
      </div>
      <div aria-live="polite">
        {etat.type === 'ok' && <Info>{etat.message}</Info>}
        {etat.type === 'erreur' && <Alerte>{etat.message}</Alerte>}
      </div>
    </div>
  )
}
