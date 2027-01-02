import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { api } from '../api'
import { couleurs, polices } from '../theme/jetons'
import { Champ } from '../ui/Champ'
import { Lien } from '../ui/Lien'
import { Texte } from '../ui/Texte'
import { Avatar } from './Avatar'
import type { Joueur } from './resumes'

const LETTRES_MIN = 2
const PAUSE_MS = 250

type Props = {
  libelle: string
  /** Joueurs à ne pas proposer (déjà dans le match, par exemple). */
  exclus?: string[]
  choix: Joueur | null
  surChoix: (joueur: Joueur | null) => void
}

type Etat = { texte: string; joueurs: Joueur[] | null; message: string }

/**
 * Trouver un joueur inscrit par les premières lettres de son surnom, comme le web (joueurs/RechercheJoueur.tsx) :
 * « la » propose Laila. On ne peut valider qu'un joueur de la liste, donc un vrai compte TeamSlot.
 */
export function RechercheJoueur({ libelle, exclus = [], choix, surChoix }: Props) {
  const [texte, setTexte] = useState('')
  const [etat, setEtat] = useState<Etat>({ texte: '', joueurs: null, message: '' })
  const propre = texte.trim()

  useEffect(() => {
    if (propre.length < LETTRES_MIN) return
    let actif = true
    const fixer = (joueurs: Joueur[] | null, message: string) => {
      if (actif) setEtat({ texte: propre, joueurs, message })
    }
    const minuterie = setTimeout(() => {
      api()
        .identity.GET('/api/v1/users', { params: { query: { displayName: propre } } })
        .then(({ data, response }) => {
          if (data) fixer(data, '')
          else
            fixer(
              null,
              response.status === 429
                ? 'Trop de recherches, attends une minute.'
                : 'Recherche impossible pour le moment.',
            )
        })
        .catch(() => fixer(null, 'Recherche impossible pour le moment.'))
    }, PAUSE_MS)
    return () => {
      actif = false
      clearTimeout(minuterie)
    }
  }, [propre])

  if (choix)
    return (
      <View style={styles.bloc}>
        <Text style={styles.libelle}>{libelle}</Text>
        <View style={styles.ligne}>
          <Avatar id={choix.id} nom={choix.displayName} aUnePhoto={choix.hasPhoto} />
          <Text style={styles.nom}>{choix.displayName}</Text>
        </View>
        <Lien
          libelle="Choisir quelqu’un d’autre"
          onPress={() => {
            surChoix(null)
            setTexte('')
          }}
        />
      </View>
    )

  const aJour = propre.length >= LETTRES_MIN && etat.texte === propre
  const joueurs = aJour ? (etat.joueurs ?? []).filter((j) => !exclus.includes(j.id)) : []
  const message =
    !aJour || joueurs.length > 0
      ? ''
      : etat.message ||
        (etat.joueurs && etat.joueurs.length > 0
          ? 'Ce joueur est déjà là.'
          : 'Aucun joueur inscrit sur TeamSlot ne commence par ces lettres.')

  return (
    <View style={styles.bloc}>
      <Champ
        libelle={libelle}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={40}
        value={texte}
        onChangeText={setTexte}
        aide="Tape les 2 premières lettres de son surnom."
      />
      {joueurs.length > 0 ? (
        <View style={styles.liste}>
          {joueurs.map((j) => (
            <Pressable
              key={j.id}
              accessibilityRole="button"
              accessibilityLabel={`Choisir ${j.displayName}`}
              onPress={() => {
                surChoix(j)
                setTexte('')
              }}
              style={({ pressed }) => [styles.option, pressed && styles.pressee]}
            >
              <Avatar id={j.id} nom={j.displayName} aUnePhoto={j.hasPhoto} />
              <Text style={styles.nom}>{j.displayName}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {message ? <Texte accessibilityLiveRegion="polite">{message}</Texte> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bloc: { gap: 8 },
  libelle: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 14 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nom: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 16 },
  liste: { borderWidth: 1, borderColor: couleurs.ligne, backgroundColor: couleurs.nuitClaire },
  option: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pressee: { backgroundColor: couleurs.gazon },
})
