import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { formatHeure, formatJour } from '../../src/format'
import {
  lireNotifications,
  marquerLue,
  TEXTES,
  type Notification,
} from '../../src/matchs/notifications'
import { couleurs, polices } from '../../src/theme/jetons'
import { Alerte } from '../../src/ui/Alerte'
import { Chargement } from '../../src/ui/Chargement'
import { EnTetePage } from '../../src/ui/EnTetePage'
import { Texte } from '../../src/ui/Texte'

/**
 * Mes notifications, reprises du web (pages/Notifications.tsx, SCRUM-81) : fil daté, non lues marquées d'un carré
 * citron et annoncées « Non lue ». Ouvrir une notification la marque comme lue puis mène au match. Relue à chaque
 * retour sur l'onglet. Le serveur ne renvoie que mes notifications (sub du JWT).
 */
export default function Notifications() {
  const [essai, setEssai] = useState(0)
  const [liste, setListe] = useState<Notification[] | null | undefined>(undefined)

  useFocusEffect(
    useCallback(() => {
      if (essai > 0) setListe(undefined)
      let actif = true
      lireNotifications().then((l) => {
        if (actif) setListe(l)
      })
      return () => {
        actif = false
      }
    }, [essai]),
  )

  async function ouvrir(n: Notification) {
    if (!n.readAt) {
      await marquerLue(n.id)
      const lue = new Date().toISOString()
      setListe((avant) => avant?.map((x) => (x.id === n.id ? { ...x, readAt: lue } : x)))
    }
    router.push(`/matchs/${n.matchId}`)
  }

  const nonLues = liste?.filter((n) => !n.readAt).length ?? 0

  const entete = (
    <View>
      <EnTetePage
        surtitre="Ton fil"
        titre="Notifications"
        accroche="Ce qui s’est passé sur tes matchs. Ouvre une notification pour aller au match."
      />
      {liste && liste.length > 0 ? (
        <Texte style={styles.resume}>
          {nonLues} {nonLues > 1 ? 'non lues' : 'non lue'}
        </Texte>
      ) : null}
      {liste === undefined ? (
        <View style={styles.etat}>
          <Chargement texte="Chargement…" />
        </View>
      ) : null}
      {liste === null ? (
        <View style={styles.etat}>
          <Alerte>Impossible de charger tes notifications. Réessaie dans un instant.</Alerte>
        </View>
      ) : null}
      {liste?.length === 0 ? (
        <Text style={[styles.vide, styles.etat]}>Aucune notification pour l’instant.</Text>
      ) : null}
    </View>
  )

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <FlatList
        data={liste ?? []}
        refreshing={essai > 0 && liste === undefined}
        onRefresh={() => {
          setListe(undefined)
          setEssai((n) => n + 1)
        }}
        keyExtractor={(n) => n.id}
        ListHeaderComponent={entete}
        contentContainerStyle={styles.liste}
        renderItem={({ item: n }) => {
          const quand = `${formatJour(n.createdAt)} à ${formatHeure(n.createdAt)}`
          const texte = TEXTES[n.type] ?? ''
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${n.readAt ? '' : 'Non lue : '}${texte} ${quand}`}
              accessibilityHint="Ouvrir le match"
              onPress={() => ouvrir(n)}
              style={({ pressed }) => [styles.rangee, pressed && styles.rangeePressee]}
            >
              <View style={[styles.carre, n.readAt ? styles.carreLu : styles.carreNonLu]} />
              <View style={styles.corps}>
                <Text style={n.readAt ? styles.texteLu : styles.texteNonLu}>{texte}</Text>
                <Texte style={styles.quand}>{quand}</Texte>
              </View>
            </Pressable>
          )
        }}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  liste: { padding: 24, paddingBottom: 48 },
  resume: { marginTop: 16, fontSize: 14 },
  etat: { marginTop: 32, gap: 16 },
  vide: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 22 },
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 13,
    marginTop: 12,
    backgroundColor: couleurs.surface,
    borderColor: couleurs.ligne,
  },
  rangeePressee: { backgroundColor: couleurs.nuitClaire },
  carre: { width: 12, height: 12 },
  carreNonLu: { backgroundColor: couleurs.citron },
  carreLu: { borderWidth: 1, borderColor: couleurs.sauge },
  corps: { flex: 1, gap: 4 },
  texteNonLu: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 17 },
  texteLu: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 17 },
  quand: { fontSize: 13, lineHeight: 18 },
})
