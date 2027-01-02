import type { MessagingComponents } from '@teamslot/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../../src/api'
import { titreDuMatch } from '../../../src/messages/titre'
import { couleurs, polices } from '../../../src/theme/jetons'
import { Alerte } from '../../../src/ui/Alerte'
import { Chargement } from '../../../src/ui/Chargement'
import { EnTetePage } from '../../../src/ui/EnTetePage'
import { Lien } from '../../../src/ui/Lien'
import { Texte } from '../../../src/ui/Texte'

type Apercu = MessagingComponents['schemas']['Conversation'] & { titre: string }
type Tranche = { liste: Apercu[]; suite: string | null }

async function lire(cursor?: string): Promise<Tranche | null> {
  try {
    const { data } = await api().messaging.GET('/api/v1/conversations', {
      params: { query: { limit: 20, ...(cursor ? { cursor } : {}) } },
    })
    if (!data) return null
    const liste = await Promise.all(
      data.items.map(async (c) => ({
        ...c,
        titre: await titreDuMatch(c.matchId, c.lastActivityAt),
      })),
    )
    return { liste, suite: data.nextCursor ?? null }
  } catch {
    return null
  }
}

/** Mes discussions, reprises du web (pages/Discussions.tsx, SCRUM-51) : une par match, relues à chaque retour. */
export default function Discussions() {
  // undefined : chargement ; null : erreur
  const [tranche, setTranche] = useState<Tranche | null | undefined>(undefined)
  const [essai, setEssai] = useState(0)
  const [occupe, setOccupe] = useState(false)
  const [erreurSuite, setErreurSuite] = useState(false)

  useFocusEffect(
    useCallback(() => {
      let actif = true
      if (essai > 0) setTranche(undefined)
      lire().then((t) => {
        if (actif) setTranche(t)
      })
      return () => {
        actif = false
      }
    }, [essai]),
  )

  async function suivant() {
    if (!tranche?.suite || occupe) return
    setOccupe(true)
    setErreurSuite(false)
    const t = await lire(tranche.suite)
    setOccupe(false)
    if (!t) {
      setErreurSuite(true)
      return
    }
    setTranche((avant) => {
      const deja = avant?.liste ?? []
      const nouvelles = t.liste.filter((c) => !deja.some((d) => d.matchId === c.matchId))
      return { liste: [...deja, ...nouvelles], suite: t.suite }
    })
  }

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <FlatList
        data={tranche?.liste ?? []}
        keyExtractor={(c) => c.matchId}
        contentContainerStyle={styles.contenu}
        refreshing={essai > 0 && tranche === undefined}
        onRefresh={() => setEssai((n) => n + 1)}
        ListHeaderComponent={
          <View style={styles.entete}>
            <Lien libelle="← Mes matchs" onPress={() => router.navigate('/matchs')} />
            <EnTetePage
              surtitre="Sur le terrain, ensemble"
              titre="Discussions"
              accroche="Retrouve les joueurs de tes matchs et organise votre prochain rendez-vous."
            />
            {tranche === undefined ? <Chargement texte="Chargement des discussions…" /> : null}
            {tranche === null ? (
              <>
                <Alerte>Impossible de charger tes discussions.</Alerte>
                <Lien libelle="Réessayer" onPress={() => setEssai((n) => n + 1)} />
              </>
            ) : null}
            {tranche?.liste.length === 0 ? (
              <Texte>
                Tes discussions apparaîtront après la création ou l’adhésion à un match.
              </Texte>
            ) : null}
          </View>
        }
        renderItem={({ item: c }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${c.titre}${c.unreadCount > 0 ? `, ${c.unreadCount} non lus` : ''}`}
            accessibilityHint="Ouvrir la discussion"
            onPress={() => router.push(`/matchs/discussion/${c.matchId}`)}
            style={({ pressed }) => [styles.rangee, pressed && styles.pressee]}
          >
            <View style={styles.corps}>
              <Text style={styles.titre}>{c.titre}</Text>
              <Texte numberOfLines={1} style={styles.apercu}>
                {c.lastMessage?.contentPreview ?? 'Commence la discussion'}
              </Texte>
            </View>
            {c.unreadCount > 0 ? <Text style={styles.nonLus}>{c.unreadCount}</Text> : null}
          </Pressable>
        )}
        ListFooterComponent={
          <>
            {erreurSuite ? <Alerte>Impossible de charger les discussions suivantes.</Alerte> : null}
            {tranche?.suite ? (
              <Lien
                libelle="Voir plus de discussions"
                desactive={occupe}
                onPress={() => void suivant()}
              />
            ) : null}
          </>
        }
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { padding: 24, paddingBottom: 48 },
  entete: { gap: 16, marginBottom: 16 },
  rangee: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: couleurs.ligne,
  },
  pressee: { backgroundColor: couleurs.nuitClaire },
  corps: { flex: 1, gap: 4 },
  titre: { color: couleurs.papier, fontFamily: polices.titreGras, fontSize: 17 },
  apercu: { fontSize: 14, lineHeight: 20 },
  nonLus: {
    minWidth: 28,
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: 'center',
    backgroundColor: couleurs.citron,
    color: couleurs.encre,
    fontFamily: polices.texteGras,
    fontSize: 14,
  },
})
