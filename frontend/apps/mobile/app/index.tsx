import { Redirect, router } from 'expo-router'
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { useEstConnecte } from '../src/auth/useSession'
import { couleurs, polices, rayons } from '../src/theme/jetons'
import { Bouton } from '../src/ui/Bouton'
import { Texte, Titre } from '../src/ui/Texte'

export default function Accueil() {
  const estConnecte = useEstConnecte()
  if (estConnecte) return <Redirect href="/terrains" />
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.contenu} showsVerticalScrollIndicator={false}>
        <View style={styles.marque}>
          <Text style={styles.wordmark}>
            TEAM<Text style={styles.accent}>SLOT</Text>
          </Text>
          <Text style={styles.edition}>FOOTBALL</Text>
        </View>
        <View style={styles.hero}>
          <Image
            accessible={false}
            source={require('../assets/hero-night.png')}
            style={styles.photo}
          />
        </View>
        <View style={styles.intro}>
          <Titre style={styles.titre}>
            Le terrain{'\n'}
            <Text style={styles.accent}>t’attend.</Text>
          </Titre>
          <Texte style={styles.accroche}>
            Réserve ton terrain de foot près de chez toi et trouve des joueurs.
          </Texte>
        </View>
        <View style={styles.actions}>
          <Bouton libelle="S'inscrire" onPress={() => router.push('/inscription')} />
          <Bouton
            libelle="Se connecter"
            variante="contour"
            onPress={() => router.push('/connexion')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 24, gap: 18 },
  marque: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: {
    fontFamily: polices.titre,
    color: couleurs.papier,
    fontSize: 24,
    letterSpacing: -1.5,
  },
  accent: { color: couleurs.citron },
  edition: { color: couleurs.sauge, fontFamily: polices.texteGras, fontSize: 11, letterSpacing: 2 },
  hero: {
    height: 300,
    minHeight: 230,
    borderRadius: rayons.bouton,
    overflow: 'hidden',
    backgroundColor: couleurs.gazon,
  },
  photo: { width: '100%', height: '100%', resizeMode: 'cover' },
  intro: { gap: 8 },
  titre: { fontSize: 44, lineHeight: 48, letterSpacing: -2, textTransform: 'none' },
  accroche: { fontSize: 15, lineHeight: 22, maxWidth: 330 },
  actions: { marginTop: 'auto', gap: 12 },
})
