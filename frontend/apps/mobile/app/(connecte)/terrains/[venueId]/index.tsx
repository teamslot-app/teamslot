import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { dateDuJour, formatChiffre, formatHeure, formatMontant } from '../../../../src/format'
import {
  listerCreneaux,
  trouverTerrain,
  type Creneau,
  type Terrain,
} from '../../../../src/terrains/donnees'
import { couleurs, polices } from '../../../../src/theme/jetons'
import { Alerte } from '../../../../src/ui/Alerte'
import { BandeauJours } from '../../../../src/ui/BandeauJours'
import { Chargement } from '../../../../src/ui/Chargement'
import { EnTetePage } from '../../../../src/ui/EnTetePage'
import { Lien } from '../../../../src/ui/Lien'
import { Texte } from '../../../../src/ui/Texte'

type Resultat = { cle: string; creneaux: Creneau[] | null }

const cleDe = (terrainId: string, date: string) => `${terrainId}|${date}`

/**
 * Étape 2, reprise du web (pages/Creneaux.tsx, SCRUM-153) : bandeau des jours, puis une grille d'heures ; un
 * créneau libre mène à la réservation, un créneau pris est barré et marqué « Indisponible ».
 */
export default function Creneaux() {
  const { venueId = '' } = useLocalSearchParams<{ venueId: string }>()
  // undefined : chargement ; null : erreur ; « inconnu » : terrain absent de la liste
  const [terrain, setTerrain] = useState<Terrain | 'inconnu' | null | undefined>(undefined)
  const [aujourdhui] = useState(dateDuJour)
  const [date, setDate] = useState(aujourdhui)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let actif = true
    trouverTerrain(venueId).then((t) => {
      if (actif) setTerrain(t)
    })
    return () => {
      actif = false
    }
  }, [venueId, essai])

  const terrainId = terrain && terrain !== 'inconnu' ? terrain.id : null

  useEffect(() => {
    if (!terrainId) return
    const cle = cleDe(terrainId, date)
    let actif = true // une réponse en retard ne doit pas écraser celle du jour choisi ensuite
    listerCreneaux(terrainId, date).then((creneaux) => {
      if (actif) setResultat({ cle, creneaux })
    })
    return () => {
      actif = false
    }
  }, [terrainId, date, essai])

  if (terrain === 'inconnu') return <Redirect href="/terrains" />

  function reessayer() {
    if (terrain === null) setTerrain(undefined)
    setResultat(null)
    setEssai((n) => n + 1)
  }

  const courant = terrainId && resultat?.cle === cleDe(terrainId, date) ? resultat : null
  const creneaux = courant?.creneaux ?? null
  const enErreur = terrain === null || (courant !== null && creneaux === null)
  const libres = creneaux?.filter((c) => c.available).length ?? null
  const fiche = terrain ?? null

  function ouvrir(creneau: Creneau) {
    router.push({
      pathname: '/terrains/[venueId]/[slotId]',
      params: { venueId, slotId: creneau.id, debut: creneau.start, fin: creneau.end },
    })
  }

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <Lien libelle="← Terrains" onPress={() => router.back()} />
        <EnTetePage
          surtitre="Étape 2 · Choisis ton créneau"
          titre={fiche ? fiche.name : 'Créneaux'}
          accroche="Choisis un jour, puis une heure libre. Un match dure une heure."
        />
        {fiche ? (
          <Texte style={styles.resume}>
            {formatChiffre(fiche.prixHeure)} {fiche.prixHeure.currency} par heure
            {libres !== null
              ? ` · ${libres} ${libres > 1 ? 'créneaux libres ce jour' : 'créneau libre ce jour'}`
              : ''}
            {fiche.acceptsOnSitePayment ? ' · paiement sur place' : ''}
          </Texte>
        ) : null}

        <View style={styles.jours}>
          <BandeauJours aujourdhui={aujourdhui} date={date} surChoix={setDate} />
        </View>

        {!enErreur && (terrain === undefined || courant === null) ? (
          <View style={styles.etat}>
            <Chargement texte="Chargement des créneaux…" />
          </View>
        ) : null}
        {enErreur ? (
          <View style={styles.etat}>
            <Alerte>Impossible de charger les créneaux. Vérifie ta connexion.</Alerte>
            <Lien libelle="Réessayer" onPress={reessayer} />
          </View>
        ) : null}
        {creneaux?.length === 0 ? (
          <Texte style={styles.etat}>Aucun créneau ce jour-là.</Texte>
        ) : null}

        {creneaux && creneaux.length > 0 ? (
          <View style={styles.grille}>
            {creneaux.map((creneau) => {
              const heures = `${formatHeure(creneau.start)} – ${formatHeure(creneau.end)}`
              return creneau.available ? (
                <Pressable
                  key={creneau.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Réserver ${heures}`}
                  onPress={() => ouvrir(creneau)}
                  style={({ pressed }) => [styles.case, pressed && styles.casePressee]}
                >
                  {({ pressed }) => (
                    <>
                      <Text style={[styles.heure, pressed && styles.encre]}>
                        {formatHeure(creneau.start)}
                      </Text>
                      <Text style={[styles.detail, pressed && styles.encre]}>
                        → {formatHeure(creneau.end)}
                      </Text>
                      {creneau.price ? (
                        <Text style={[styles.prix, pressed && styles.encre]}>
                          {formatMontant(creneau.price)}
                        </Text>
                      ) : null}
                    </>
                  )}
                </Pressable>
              ) : (
                <View
                  key={creneau.id}
                  accessible
                  accessibilityLabel={`${heures}, indisponible`}
                  style={[styles.case, styles.casePrise]}
                >
                  <Text style={[styles.heure, styles.heurePrise]}>
                    {formatHeure(creneau.start)}
                  </Text>
                  <Text style={styles.detail}>Indisponible</Text>
                </View>
              )
            })}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { padding: 24, paddingBottom: 48 },
  resume: { marginTop: 16, fontSize: 14 },
  jours: { marginTop: 24 },
  etat: { marginTop: 32, gap: 16 },
  grille: {
    marginTop: 24,
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: couleurs.nuitClaire,
  },
  case: {
    width: '50%',
    minHeight: 104,
    padding: 14,
    gap: 4,
    justifyContent: 'space-between',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: couleurs.nuitClaire,
  },
  casePressee: { backgroundColor: couleurs.citron },
  casePrise: { backgroundColor: couleurs.nuitClaire },
  heure: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 28 },
  heurePrise: { color: couleurs.sauge, opacity: 0.5, textDecorationLine: 'line-through' },
  detail: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 14 },
  prix: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 14 },
  encre: { color: couleurs.encre },
})
