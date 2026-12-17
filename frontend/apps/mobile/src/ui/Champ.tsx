import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'

import { couleurs, hauteurs, polices, rayons } from '../theme/jetons'

type Props = Omit<TextInputProps, 'style' | 'secureTextEntry'> & {
  libelle: string
  /** Message d'erreur du champ : affiché juste en dessous et lu avec le champ. */
  erreur?: string | null
  /** Aide sous le champ (texte ou contenu, par exemple les règles du mot de passe). */
  aide?: ReactNode
  motDePasse?: boolean
}

/**
 * Un champ de formulaire : libellé visible au-dessus (jamais seulement un placeholder), erreur dessous,
 * 48 pt de haut. Pour un mot de passe : bouton Afficher / Masquer, comme le web.
 */
export function Champ({ libelle, erreur, aide, motDePasse = false, ...reste }: Props) {
  const [visible, setVisible] = useState(false)
  return (
    <View style={styles.bloc}>
      <Text style={styles.libelle}>{libelle}</Text>
      <View>
        <TextInput
          accessibilityLabel={libelle}
          accessibilityHint={erreur ?? undefined}
          placeholderTextColor={couleurs.sauge}
          secureTextEntry={motDePasse && !visible}
          style={[
            styles.saisie,
            erreur ? styles.saisieErreur : null,
            motDePasse && styles.saisieOeil,
          ]}
          {...reste}
        />
        {motDePasse && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            accessibilityState={{ selected: visible }}
            onPress={() => setVisible((v) => !v)}
            style={styles.oeil}
          >
            <Text style={styles.oeilTexte}>{visible ? 'Masquer' : 'Afficher'}</Text>
          </Pressable>
        )}
      </View>
      {typeof aide === 'string' ? <Text style={styles.aide}>{aide}</Text> : aide}
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bloc: { gap: 6 },
  libelle: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 14 },
  saisie: {
    minHeight: hauteurs.champ,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: couleurs.ligne,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.nuitClaire,
    color: couleurs.papier,
    fontFamily: polices.texte,
    fontSize: 16,
  },
  saisieErreur: { borderColor: couleurs.alerte },
  saisieOeil: { paddingRight: 96 },
  oeil: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    minWidth: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  oeilTexte: { color: couleurs.sauge, fontFamily: polices.texteGras, fontSize: 14 },
  aide: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 14 },
  erreur: { color: couleurs.alerte, fontFamily: polices.texteMoyen, fontSize: 14 },
})
