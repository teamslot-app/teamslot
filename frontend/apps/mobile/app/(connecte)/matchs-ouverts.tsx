import type { MatchComponents } from '@teamslot/shared'
import { useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../src/api'
import { dateDuJour, formatHeure } from '../../src/format'
import { INDISPONIBLE, messageServeur, useNomsTerrains } from '../../src/matchs/commun'
import { couleurs, polices } from '../../src/theme/jetons'
import { Alerte } from '../../src/ui/Alerte'
import { BandeauJours } from '../../src/ui/BandeauJours'
import { Bouton } from '../../src/ui/Bouton'
import { Chargement } from '../../src/ui/Chargement'
import { EnTetePage } from '../../src/ui/EnTetePage'
import { Info } from '../../src/ui/Info'
import { Texte } from '../../src/ui/Texte'

type MatchOuvert = MatchComponents['schemas']['OpenMatch']
type Resultat = { date: string; matchs: MatchOuvert[] | null }
type Demande = { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

/**
 * Matchs ouverts, repris du web (pages/MatchsOuverts.tsx, SCRUM-118) : les matchs d'un jour qui cherchent des
 * joueurs, et la demande pour en rejoindre un. Le serveur ne renvoie aucun participant ; l'organisateur accepte.
 */
export default function MatchsOuverts() {
  const [aujourdhui] = useState(dateDuJour)
  const [essai, setEssai] = useState(0)
  const [date, setDate] = useState(aujourdhui)
  const [resultat, setResultat] = useState<Resultat | null>(null)
  const [demandes, setDemandes] = useState<Record<string, Demande>>({})
  const noms = useNomsTerrains()

  useEffect(() => {
    let actif = true // une réponse en retard ne doit pas écraser celle du jour choisi ensuite
    api()
      .match.GET('/api/v1/matches/open', { params: { query: { date } } })
      .then(({ data }) => {
        if (actif) setResultat({ date, matchs: data ?? null })
      })
      .catch(() => {
        if (actif) setResultat({ date, matchs: null })
      })
    return () => {
      actif = false
    }
  }, [date, essai])

  async function demander(matchId: string) {
    if (demandes[matchId]?.type === 'envoi') return
    const fixer = (d: Demande) => setDemandes((avant) => ({ ...avant, [matchId]: d }))
    fixer({ type: 'envoi' })
    try {
      // Aucun corps : le serveur lit l'identité du joueur dans le jeton.
      const { error, response } = await api().match.POST('/api/v1/matches/{id}/join', {
        params: { path: { id: matchId } },
      })
      fixer(
        response.ok
          ? { type: 'ok' }
          : { type: 'erreur', message: messageServeur(response.status, error) },
      )
    } catch {
      fixer({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  const courant = resultat && resultat.date === date ? resultat : null
  const matchs = courant?.matchs ?? null
  const places = matchs?.reduce((total, m) => total + m.openSpots, 0) ?? 0

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.contenu}
        refreshControl={
          <RefreshControl
            refreshing={essai > 0 && courant === null}
            tintColor={couleurs.citron}
            colors={[couleurs.citron]}
            onRefresh={() => {
              setResultat(null)
              setEssai((n) => n + 1)
            }}
          />
        }
      >
        <EnTetePage
          surtitre="Rejoins une équipe"
          titre="Matchs ouverts"
          accroche="Des groupes cherchent des joueurs pour compléter leur match."
        />
        {matchs && matchs.length > 0 ? (
          <Texte style={styles.resume}>
            {matchs.length} {matchs.length > 1 ? 'matchs ce jour' : 'match ce jour'} · {places}{' '}
            {places > 1 ? 'places à prendre' : 'place à prendre'}
          </Texte>
        ) : null}

        <View style={styles.jours}>
          <BandeauJours
            aujourdhui={aujourdhui}
            date={date}
            surChoix={setDate}
            libelle="Jour des matchs"
          />
        </View>

        {courant === null ? (
          <View style={styles.etat}>
            <Chargement texte="Chargement des matchs…" />
          </View>
        ) : null}
        {courant && matchs === null ? (
          <View style={styles.etat}>
            <Alerte>Impossible de charger les matchs. Réessaie dans un instant.</Alerte>
          </View>
        ) : null}
        {matchs?.length === 0 ? (
          <Texte style={styles.etat}>Aucun match ne cherche de joueurs ce jour-là.</Texte>
        ) : null}

        {matchs?.map((m) => {
          const demande = demandes[m.id]
          return (
            <View key={m.id} style={styles.rangee}>
              <View style={styles.haut}>
                <Text style={styles.heure}>{formatHeure(m.startsAt)}</Text>
                <View style={styles.corps}>
                  <Text style={styles.nom}>{noms.get(m.venueId) ?? 'Terrain'}</Text>
                  <Text style={styles.places}>
                    {m.openSpots === 1 ? '1 place ouverte' : `${m.openSpots} places ouvertes`}
                  </Text>
                </View>
              </View>
              {demande?.type === 'ok' ? (
                <Info>Demande envoyée : l’organisateur doit accepter.</Info>
              ) : (
                <Bouton
                  libelle={demande?.type === 'envoi' ? 'Envoi…' : 'Demander à rejoindre'}
                  desactive={demande?.type === 'envoi'}
                  onPress={() => demander(m.id)}
                />
              )}
              {demande?.type === 'erreur' ? <Alerte>{demande.message}</Alerte> : null}
            </View>
          )
        })}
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
  rangee: {
    gap: 14,
    padding: 16,
    borderWidth: 1,
    borderRadius: 13,
    marginTop: 12,
    backgroundColor: couleurs.surface,
    borderColor: couleurs.ligne,
  },
  haut: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  heure: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 32 },
  corps: { flex: 1, gap: 4 },
  nom: {
    color: couleurs.papier,
    fontFamily: polices.titre,
    fontSize: 18,
    textTransform: 'uppercase',
  },
  places: { color: couleurs.citron, fontFamily: polices.texteGras, fontSize: 14 },
})
