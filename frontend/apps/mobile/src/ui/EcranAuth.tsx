import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { couleurs } from '../theme/jetons'
import { Texte, Titre } from './Texte'

/**
 * Cadre des écrans Connexion, Inscription et Vérification (EcranAuth du web, sans la photo) : contenu centré
 * verticalement, défilement quand le clavier est ouvert.
 */
export function EcranAuth({
  titre,
  sousTitre,
  children,
  bas,
}: {
  titre: string
  sousTitre: string
  children: ReactNode
  bas?: ReactNode
}) {
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView
        style={styles.page}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <Titre adjustsFontSizeToFit numberOfLines={2} style={styles.titre}>
            {titre}
          </Titre>
          <Texte style={styles.sousTitre}>{sousTitre}</Texte>
          <View style={styles.formulaire}>{children}</View>
          {bas ? <View style={styles.bas}>{bas}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  titre: { fontSize: 34, lineHeight: 40, textTransform: 'none' },
  sousTitre: { marginTop: 8 },
  formulaire: { marginTop: 32, gap: 20 },
  bas: { marginTop: 32, gap: 4 },
})
