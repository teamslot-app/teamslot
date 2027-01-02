import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

const COTE = 512

/** Erreur affichable telle quelle. */
export class PhotoRefusee extends Error {}

/**
 * Ouvre la galerie du téléphone et rend la photo choisie, recadrée en carré, réduite et ré-encodée en JPEG (Base64).
 * null si la personne annule. Le sélecteur du système ne donne accès qu'à l'image choisie : aucune permission à
 * demander. La position GPS du fichier d'origine ne quitte pas le téléphone ; le serveur refait le contrôle.
 */
export async function choisirPhoto(): Promise<string | null> {
  const choix = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    exif: false,
    quality: 1,
  })
  const image = choix.canceled ? undefined : choix.assets[0]
  if (!image) return null
  try {
    // iOS recadre toujours en carré ; certains téléphones Android non : on recadre ici dans tous les cas.
    const cote = Math.min(image.width, image.height)
    const travail = ImageManipulator.manipulate(image.uri)
      .crop({
        originX: Math.floor((image.width - cote) / 2),
        originY: Math.floor((image.height - cote) / 2),
        width: cote,
        height: cote,
      })
      .resize({ width: COTE, height: COTE })
    const rendu = await travail.renderAsync()
    const fichier = await rendu.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.85,
      base64: true,
    })
    if (fichier.base64) return fichier.base64
  } catch {
    // message commun ci-dessous
  }
  throw new PhotoRefusee('Cette image est illisible. Essaie avec une autre.')
}
