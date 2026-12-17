import { useState } from 'react'
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import { chercherPays, type Pays } from '../pays'
import { couleurs, hauteurs, polices, rayons } from '../theme/jetons'
import { Bouton } from './Bouton'
import { Champ } from './Champ'

type Props = {
  pays: Pays
  onPays: (pays: Pays) => void
  numero: string
  onNumero: (numero: string) => void
  erreur?: string | null
}

/**
 * Téléphone en deux parties, comme le web : le pays (drapeau + indicatif, liste avec recherche) puis le numéro.
 */
export function ChampTelephone({ pays, onPays, numero, onNumero, erreur }: Props) {
  const [ouvert, setOuvert] = useState(false)
  const [recherche, setRecherche] = useState('')
  return (
    <View style={styles.bloc}>
      <Text style={styles.libelle}>Téléphone</Text>
      <View style={styles.ligne}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pays : ${pays.nom}, +${pays.indicatif}. Changer de pays`}
          onPress={() => setOuvert(true)}
          style={[styles.pays, erreur ? styles.bordureErreur : null]}
        >
          <Text style={styles.paysTexte}>
            {pays.drapeau} +{pays.indicatif}
          </Text>
        </Pressable>
        <TextInput
          accessibilityLabel="Numéro de téléphone"
          accessibilityHint={erreur ?? undefined}
          keyboardType="phone-pad"
          autoComplete="tel-national"
          textContentType="telephoneNumber"
          placeholder={pays.code === 'MA' ? '6 12 34 56 78' : 'Numéro'}
          placeholderTextColor={couleurs.sauge}
          value={numero}
          onChangeText={onNumero}
          style={[styles.numero, erreur ? styles.bordureErreur : null]}
        />
      </View>
      <Text style={styles.aide}>
        Choisis ton pays, puis tape ton numéro (avec ou sans le 0 du début).
      </Text>
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}

      <Modal visible={ouvert} animationType="slide" onRequestClose={() => setOuvert(false)}>
        <View style={styles.modale}>
          <Champ
            libelle="Chercher un pays"
            autoCorrect={false}
            value={recherche}
            onChangeText={setRecherche}
          />
          <FlatList
            data={chercherPays(recherche)}
            keyExtractor={(p) => p.code}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.nom}, +${item.indicatif}`}
                onPress={() => {
                  onPays(item)
                  setOuvert(false)
                  setRecherche('')
                }}
                style={styles.option}
              >
                <Text style={styles.optionTexte}>
                  {item.drapeau} +{item.indicatif} {item.nom}
                </Text>
              </Pressable>
            )}
          />
          <Bouton libelle="Fermer" variante="contour" onPress={() => setOuvert(false)} />
        </View>
      </Modal>
    </View>
  )
}

const saisie = {
  minHeight: hauteurs.champ,
  borderWidth: 1,
  borderColor: couleurs.sauge,
  borderRadius: rayons.champ,
  backgroundColor: couleurs.nuitClaire,
} as const

const styles = StyleSheet.create({
  bloc: { gap: 6 },
  libelle: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 14 },
  ligne: { flexDirection: 'row', gap: 8 },
  pays: { ...saisie, paddingHorizontal: 12, justifyContent: 'center' },
  paysTexte: { color: couleurs.papier, fontFamily: polices.texte, fontSize: 16 },
  numero: {
    ...saisie,
    flex: 1,
    paddingHorizontal: 16,
    color: couleurs.papier,
    fontFamily: polices.texte,
    fontSize: 16,
  },
  bordureErreur: { borderColor: couleurs.alerte },
  aide: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 14 },
  erreur: { color: couleurs.alerte, fontFamily: polices.texteMoyen, fontSize: 14 },
  modale: { flex: 1, gap: 16, padding: 24, paddingTop: 48, backgroundColor: couleurs.nuit },
  option: {
    minHeight: 48,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: couleurs.nuitClaire,
  },
  optionTexte: { color: couleurs.papier, fontFamily: polices.texte, fontSize: 16 },
})
