import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../../src/api'
import { fonctions } from '../../../src/fonctions'
import { formatHeure, formatJour } from '../../../src/format'
import { STATUTS, useNomsTerrains, type Match } from '../../../src/matchs/commun'
import { couleurs, polices } from '../../../src/theme/jetons'
import { Alerte } from '../../../src/ui/Alerte'
import { Bouton } from '../../../src/ui/Bouton'
import { Chargement } from '../../../src/ui/Chargement'
import { EnTetePage } from '../../../src/ui/EnTetePage'
import { Lien } from '../../../src/ui/Lien'
import { Texte } from '../../../src/ui/Texte'

// Créneau d'une heure, puis 24 h (docs/api/match.yaml) ; le serveur décide.
const VOTE_OUVERT_MS = 25 * 3600_000
const debut = (m: Match) => new Date(m.startsAt ?? 0).getTime()

const FUSEAU = 'Africa/Casablanca'
/** Morceaux de date à Marrakech, pour le bloc « calendrier » d'une rangée : jour de la semaine, numéro, mois. */
const morceau = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: FUSEAU }).format(new Date(iso))

/**
 * Mes matchs, repris du web (pages/MesMatchs.tsx, SCRUM-77) : les matchs que j'organise ou où je suis
 * inscrit, à venir puis joués (SCRUM-165 : score et vote) ; les annulés restent affichés, barrés. Aucun identifiant envoyé : le serveur lit le jeton.
 */
export default function MesMatchs() {
  // undefined : chargement ; null : erreur
  const [lus, setMatchs] = useState<Match[] | null | undefined>(undefined)
  const [joues, setJoues] = useState<{ liste: Match[]; luA: number }>({ liste: [], luA: 0 })
  const [essai, setEssai] = useState(0)
  const noms = useNomsTerrains()

  useEffect(() => {
    let actif = true
    api()
      .match.GET('/api/v1/matches')
      .then(({ data }) => {
        if (actif) setMatchs(data ?? null)
      })
      .catch(() => {
        if (actif) setMatchs(null)
      })
    // En cas d'échec, la page reste utilisable sans les matchs joués.
    api()
      .match.GET('/api/v1/matches', { params: { query: { period: 'played' } } })
      .then(({ data }) => {
        const luA = Date.now()
        if (actif && data)
          setJoues({ liste: data.filter((m) => m.startsAt && debut(m) <= luA), luA })
      })
      .catch(() => undefined)
    return () => {
      actif = false
    }
  }, [essai])

  // Un match en cours est dans les deux listes du serveur : on le montre une fois, avec son vote.
  const matchs = lus && lus.filter((m) => !joues.liste.some((j) => j.id === m.id))
  const premierJoue = joues.liste[0]?.id
  const actifs = matchs?.filter((m) => m.status !== 'CANCELLED') ?? []
  const aRegler = actifs.filter((m) => m.status === 'PENDING_PAYMENT').length

  const entete = (
    <View>
      <EnTetePage
        surtitre="Ton calendrier"
        titre="Mes matchs"
        accroche="Les matchs à venir que tu organises ou où tu es inscrit."
      />
      {matchs && matchs.length > 0 ? (
        <Texte style={styles.resume}>
          {actifs.length} {actifs.length > 1 ? 'matchs à venir' : 'match à venir'} · {aRegler} en
          attente de paiement
        </Texte>
      ) : null}
      {fonctions.discussions ? (
        <Lien libelle="Discussions" onPress={() => router.push('/matchs/discussions')} />
      ) : null}
      {matchs === undefined ? (
        <View style={styles.etat}>
          <Chargement texte="Chargement des matchs…" />
        </View>
      ) : null}
      {matchs === null ? (
        <View style={styles.etat}>
          <Alerte>Impossible de charger tes matchs. Réessaie dans un instant.</Alerte>
          <Lien
            libelle="Réessayer"
            onPress={() => {
              setMatchs(undefined)
              setEssai((n) => n + 1)
            }}
          />
        </View>
      ) : null}
      {matchs?.length === 0 ? (
        <View style={styles.etat}>
          <Text style={styles.vide}>Aucun match à venir.</Text>
          <Texte>Choisis un terrain et une heure : ton match apparaîtra ici.</Texte>
          <Bouton libelle="Réserver un terrain" onPress={() => router.navigate('/terrains')} />
        </View>
      ) : null}
    </View>
  )

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <FlatList
        data={[...(matchs ?? []), ...joues.liste]}
        refreshing={essai > 0 && matchs === undefined}
        onRefresh={() => {
          setMatchs(undefined)
          setEssai((n) => n + 1)
        }}
        keyExtractor={(m) => m.id}
        ListHeaderComponent={entete}
        contentContainerStyle={styles.liste}
        renderItem={({ item: m }) => {
          const annule = m.status === 'CANCELLED'
          const quand = m.startsAt
            ? `${formatJour(m.startsAt)} à ${formatHeure(m.startsAt)}`
            : 'Match'
          const ou = (m.venueId && noms.get(m.venueId)) ?? 'Terrain'
          const statut = STATUTS[m.status] ?? m.status
          const joue = joues.liste.includes(m)
          const voteOuvert = joue && joues.luA < debut(m) + VOTE_OUVERT_MS
          const action = voteOuvert
            ? 'Score et vote du MVP'
            : joue
              ? 'Voir le résultat'
              : 'Voir le match'
          const rangee = (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${quand}, ${ou}, ${statut}`}
              accessibilityHint={action}
              onPress={() => router.push(`/matchs/${m.id}`)}
              style={({ pressed }) => [
                styles.rangee,
                pressed && styles.rangeePressee,
                annule && styles.annule,
              ]}
            >
              {m.startsAt ? (
                <View style={styles.calendrier}>
                  <Text style={styles.petitCal}>{morceau(m.startsAt, { weekday: 'short' })}</Text>
                  <Text style={styles.numeroCal}>{morceau(m.startsAt, { day: 'numeric' })}</Text>
                  <Text style={styles.petitCal}>{morceau(m.startsAt, { month: 'short' })}</Text>
                </View>
              ) : null}
              <View style={styles.corps}>
                <Text style={[styles.quand, annule && styles.barre]}>{quand}</Text>
                <Texte style={styles.petit}>
                  {ou} · {statut}
                </Texte>
                <Text style={styles.voir}>{action} →</Text>
              </View>
            </Pressable>
          )
          if (m.id !== premierJoue) return rangee
          return (
            <View>
              <Text accessibilityRole="header" style={styles.titreJoues}>
                Matchs joués
              </Text>
              <Texte style={styles.petit}>
                Saisis le score et vote pour le joueur du match, jusqu’à 24 h après la fin.
              </Texte>
              {rangee}
            </View>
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
  vide: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 26 },
  titreJoues: {
    marginTop: 40,
    color: couleurs.papier,
    fontFamily: polices.titre,
    fontSize: 26,
  },
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 20,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderRadius: 13,
    marginTop: 12,
    backgroundColor: couleurs.surface,
    borderColor: couleurs.ligne,
  },
  rangeePressee: { backgroundColor: couleurs.nuitClaire },
  annule: { opacity: 0.6 },
  calendrier: {
    width: 64,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: couleurs.nuitClaire,
  },
  petitCal: {
    color: couleurs.sauge,
    fontFamily: polices.texteGras,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  numeroCal: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 28, lineHeight: 32 },
  corps: { flex: 1, gap: 4 },
  quand: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 18 },
  barre: { textDecorationLine: 'line-through' },
  petit: { fontSize: 14, lineHeight: 20 },
  voir: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 14 },
})
