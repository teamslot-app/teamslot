import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { fonctions } from '../../../src/fonctions'
import { formatChiffre, formatMontant } from '../../../src/format'
import { listerTerrains, type Terrain } from '../../../src/terrains/donnees'
import { couleurs, polices } from '../../../src/theme/jetons'
import { Alerte } from '../../../src/ui/Alerte'
import { Chargement } from '../../../src/ui/Chargement'
import { EnTetePage } from '../../../src/ui/EnTetePage'
import { Lien } from '../../../src/ui/Lien'
import { Texte } from '../../../src/ui/Texte'

/** Description lue par les lecteurs d'écran pour une rangée entière. */
function description(t: Terrain): string {
  const morceaux = [t.name, `${formatMontant(t.prixHeure)} par heure`]
  if (t.acceptsOnSitePayment) morceaux.push('paiement sur place')
  if (t.annulationGratuiteHeures !== undefined)
    morceaux.push(`annulation gratuite jusqu’à ${t.annulationGratuiteHeures} h avant`)
  if (t.equipment.length > 0)
    morceaux.push(`équipements : ${t.equipment.map((e) => e.name).join(', ')}`)
  return morceaux.join(', ')
}

/**
 * Étape 1, reprise du web (pages/Terrains.tsx, SCRUM-153) : terrains publiés, un par rangée, numérotés, prix en
 * grand, équipements et règle d'annulation visibles avant d'appuyer. Toute la rangée mène aux créneaux.
 */
export default function Terrains() {
  // undefined : chargement ; null : erreur
  const [terrains, setTerrains] = useState<Terrain[] | null | undefined>(undefined)
  const [essai, setEssai] = useState(0)
  const [recherche, setRecherche] = useState('')

  useEffect(() => {
    let actif = true // l'écran quitté avant la réponse ne doit plus rien afficher
    listerTerrains().then((liste) => {
      if (actif) setTerrains(liste)
    })
    return () => {
      actif = false
    }
  }, [essai])

  function reessayer() {
    setTerrains(undefined)
    setEssai((n) => n + 1)
  }

  const visibles =
    terrains?.filter((t) =>
      t.name.toLocaleLowerCase('fr').includes(recherche.trim().toLocaleLowerCase('fr')),
    ) ?? []
  const entete = (
    <View>
      <EnTetePage
        surtitre="Étape 1 · Choisis ton terrain"
        titre="Terrains"
        accroche="Choisis un terrain pour voir ses créneaux libres."
      />
      {fonctions.recherche ? (
        <Lien libelle="Chercher près de moi" onPress={() => router.push('/terrains/proximite')} />
      ) : null}
      {terrains ? (
        <View style={styles.recherche}>
          <TextInput
            accessibilityLabel="Rechercher un terrain"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Rechercher un terrain"
            placeholderTextColor={couleurs.sauge}
            value={recherche}
            onChangeText={setRecherche}
            style={styles.saisie}
          />
          <Texte style={styles.nombre}>
            {visibles.length} {visibles.length === 1 ? 'terrain' : 'terrains'}
          </Texte>
        </View>
      ) : null}
      {terrains && terrains.length > 0 && visibles.length === 0 ? (
        <Texte style={styles.etat}>Aucun terrain ne correspond à ta recherche.</Texte>
      ) : null}
      {terrains === undefined ? (
        <View style={styles.etat}>
          <Chargement texte="Chargement des terrains…" />
        </View>
      ) : null}
      {terrains === null ? (
        <View style={styles.etat}>
          <Alerte>Impossible de charger les terrains. Vérifie ta connexion.</Alerte>
          <Lien libelle="Réessayer" onPress={reessayer} />
        </View>
      ) : null}
      {terrains?.length === 0 ? (
        <Texte style={styles.etat}>Aucun terrain publié pour le moment.</Texte>
      ) : null}
    </View>
  )

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <FlatList
        data={visibles}
        refreshing={essai > 0 && terrains === undefined}
        onRefresh={reessayer}
        keyExtractor={(t) => t.id}
        ListHeaderComponent={entete}
        contentContainerStyle={styles.liste}
        renderItem={({ item: terrain }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={description(terrain)}
            accessibilityHint="Voir les créneaux"
            onPress={() => router.push(`/terrains/${terrain.id}`)}
            style={({ pressed }) => [styles.rangee, pressed && styles.rangeePressee]}
          >
            <View style={styles.vignette} accessible={false}>
              <View style={styles.terrain}>
                <View style={styles.ligneTerrain} />
                <View style={styles.cercleTerrain} />
              </View>
            </View>
            <View style={styles.corps}>
              <Text style={styles.nom}>{terrain.name}</Text>
              {terrain.acceptsOnSitePayment ? (
                <Text style={styles.option}>✓ Paiement sur place</Text>
              ) : null}
              {terrain.annulationGratuiteHeures !== undefined ? (
                <Texte style={styles.petit}>
                  Annulation gratuite jusqu’à {terrain.annulationGratuiteHeures} h avant
                </Texte>
              ) : null}
              {terrain.equipment.length > 0 ? (
                <Texte style={styles.petit}>
                  {terrain.equipment.map((e) => e.name).join(' · ')}
                </Texte>
              ) : null}
              <View style={styles.pied}>
                <View>
                  <Text style={styles.prix}>{formatChiffre(terrain.prixHeure)}</Text>
                  <Text style={styles.unite}>{terrain.prixHeure.currency} / heure</Text>
                </View>
                <Text style={styles.voir}>Voir les créneaux →</Text>
              </View>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  liste: { padding: 24, paddingBottom: 48 },
  etat: { marginTop: 32, gap: 16 },
  rangee: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 13,
    marginTop: 12,
    backgroundColor: couleurs.surface,
    borderColor: couleurs.ligne,
  },
  rangeePressee: { backgroundColor: couleurs.nuitClaire },
  recherche: { marginTop: 16, marginBottom: 4, gap: 8 },
  saisie: {
    minHeight: 48,
    paddingHorizontal: 14,
    backgroundColor: couleurs.surface,
    borderColor: couleurs.ligne,
    borderWidth: 1,
    borderRadius: 10,
    color: couleurs.papier,
    fontFamily: polices.texte,
    fontSize: 15,
  },
  nombre: { fontSize: 13, lineHeight: 18 },
  vignette: {
    width: 54,
    height: 54,
    borderRadius: 9,
    backgroundColor: couleurs.gazon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  terrain: {
    width: 40,
    height: 29,
    borderWidth: 1,
    borderColor: couleurs.craie,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 3,
  },
  ligneTerrain: { position: 'absolute', width: 1, height: '100%', backgroundColor: couleurs.craie },
  cercleTerrain: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: couleurs.craie,
  },
  corps: { flex: 1, gap: 6 },
  nom: {
    color: couleurs.papier,
    fontFamily: polices.titre,
    fontSize: 20,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  option: { color: couleurs.citron, fontFamily: polices.texteGras, fontSize: 14 },
  petit: { fontSize: 14, lineHeight: 20 },
  pied: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  prix: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 30, lineHeight: 36 },
  unite: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 12, letterSpacing: 1.5 },
  voir: { color: couleurs.citron, fontFamily: polices.texteGras, fontSize: 14 },
})
