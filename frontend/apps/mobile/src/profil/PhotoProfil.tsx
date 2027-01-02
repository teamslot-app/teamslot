import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { api } from '../api'
import { Avatar } from '../joueurs/Avatar'
import { choisirPhoto, PhotoRefusee } from '../joueurs/choisirPhoto'
import { oublierPhoto, usePhoto } from '../joueurs/photos'
import { Alerte } from '../ui/Alerte'
import { Info } from '../ui/Info'
import { Lien } from '../ui/Lien'

type Etat =
  | { type: 'repos' }
  | { type: 'envoi' }
  | { type: 'ok'; message: string }
  | { type: 'erreur'; message: string }

const ECHEC = 'Photo non enregistrée. Réessaie dans un instant.'

/** Ma photo de profil, comme le web (profil/PhotoProfil.tsx) : ajouter, remplacer, supprimer. */
export function PhotoProfil({ id, nom }: { id: string; nom: string }) {
  const [version, setVersion] = useState(0)
  const [etat, setEtat] = useState<Etat>({ type: 'repos' })
  const aUnePhoto = usePhoto(id, true, version) !== null
  const occupe = etat.type === 'envoi'

  async function enregistrer(
    appel: () => Promise<{ response: Response; error?: unknown } | null>,
    message: string,
  ) {
    setEtat({ type: 'envoi' })
    try {
      const resultat = await appel()
      if (!resultat) {
        setEtat({ type: 'repos' }) // choix annulé
        return
      }
      if (!resultat.response.ok) {
        const detail = (resultat.error as { detail?: unknown } | undefined)?.detail
        const lisible = resultat.response.status === 400 && typeof detail === 'string'
        setEtat({ type: 'erreur', message: lisible ? detail : ECHEC })
        return
      }
      oublierPhoto(id)
      setVersion((v) => v + 1)
      setEtat({ type: 'ok', message })
    } catch (e) {
      setEtat({ type: 'erreur', message: e instanceof PhotoRefusee ? e.message : ECHEC })
    }
  }

  const ajouter = () =>
    enregistrer(async () => {
      const image = await choisirPhoto()
      return image ? api().identity.PUT('/api/v1/users/me/photo', { body: { image } }) : null
    }, 'Photo enregistrée.')

  return (
    <View style={styles.bloc}>
      <Avatar id={id} nom={nom} aUnePhoto grand version={version} />
      <View style={styles.actions}>
        <Lien
          libelle={occupe ? 'Envoi…' : aUnePhoto ? 'Changer la photo' : 'Ajouter une photo'}
          desactive={occupe}
          onPress={() => void ajouter()}
        />
        {aUnePhoto ? (
          <Lien
            libelle="Supprimer la photo"
            desactive={occupe}
            onPress={() =>
              void enregistrer(
                () => api().identity.DELETE('/api/v1/users/me/photo'),
                'Photo supprimée.',
              )
            }
          />
        ) : null}
      </View>
      {etat.type === 'ok' ? <Info>{etat.message}</Info> : null}
      {etat.type === 'erreur' ? <Alerte>{etat.message}</Alerte> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bloc: { gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
})
