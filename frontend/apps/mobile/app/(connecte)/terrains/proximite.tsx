import type { SearchComponents } from '@teamslot/shared'
import * as Location from 'expo-location'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../../src/api'
import { formatHeure, formatJour, formatMontant } from '../../../src/format'
import { INDISPONIBLE, messageServeur } from '../../../src/matchs/commun'
import { arrondir, distance, RAYONS, VILLES } from '../../../src/recherche/criteres'
import { couleurs, polices } from '../../../src/theme/jetons'
import { Alerte } from '../../../src/ui/Alerte'
import { Bouton } from '../../../src/ui/Bouton'
import { Chargement } from '../../../src/ui/Chargement'
import { Choix } from '../../../src/ui/Choix'
import { EnTetePage } from '../../../src/ui/EnTetePage'
import { Info } from '../../../src/ui/Info'
import { Lien } from '../../../src/ui/Lien'
import { Texte } from '../../../src/ui/Texte'

type Mode = 'terrains' | 'matchs'
type Terrain = SearchComponents['schemas']['VenueResult']
type Match = SearchComponents['schemas']['OpenMatchResult']
type Resultats = { total: number; page: number } & (
  { mode: 'terrains'; liste: Terrain[] } | { mode: 'matchs'; liste: Match[] }
)
type Centre = { lat: number; lon: number }
type Demande = { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

const PAR_PAGE = 12
const MODES = [
  { valeur: 'terrains', texte: 'Terrains' },
  { valeur: 'matchs', texte: 'Matchs ouverts' },
] as const

/**
 * Terrains et matchs ouverts autour d'une ville ou de ma position, comme le web (pages/Recherche.tsx, SCRUM-53),
 * sans la carte. La position n'est demandée qu'à l'appui sur « Autour de moi », arrondie à environ 100 m avant
 * l'envoi, et jamais gardée sur le téléphone.
 */
export default function Proximite() {
  const [mode, setMode] = useState<Mode>('terrains')
  const [ville, setVille] = useState<string | null>(VILLES[0].nom)
  const [centre, setCentre] = useState<Centre>(VILLES[0])
  const [rayon, setRayon] = useState<number>(5000)
  const [resultats, setResultats] = useState<Resultats | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const [demandes, setDemandes] = useState<Record<string, Demande>>({})
  const derniere = useRef(0) // une réponse en retard ne doit pas écraser la recherche suivante

  async function chercher(c: Centre, m: Mode = mode, r: number = rayon, page = 0) {
    const numero = ++derniere.current
    setOccupe(true)
    setErreur('')
    if (page === 0) setResultats(null)
    const query = { lat: arrondir(c.lat), lon: arrondir(c.lon), radius: r, page, size: PAR_PAGE }
    try {
      const reponse =
        m === 'terrains'
          ? await api().search.GET('/api/v1/search/venues', { params: { query } })
          : await api().search.GET('/api/v1/search/matches/open', { params: { query } })
      if (numero !== derniere.current) return
      if (!reponse.data) {
        setErreur(
          reponse.response.status === 429
            ? 'Trop de recherches, attends une minute.'
            : 'Recherche impossible pour le moment.',
        )
        return
      }
      const { content, totalElements } = reponse.data
      setResultats((avant) => {
        // Page suivante : ajoutée à la liste déjà affichée.
        const debut = page > 0 && avant?.mode === m ? avant.liste : []
        return {
          mode: m,
          liste: [...debut, ...content],
          total: totalElements,
          page,
        } as Resultats
      })
    } catch {
      if (numero === derniere.current) setErreur('Le service de recherche n’est pas joignable.')
    } finally {
      if (numero === derniere.current) setOccupe(false)
    }
  }

  function choisirVille(nom: string) {
    const v = VILLES.find((x) => x.nom === nom)
    if (!v) return
    setVille(nom)
    setCentre(v)
    void chercher(v)
  }

  async function autourDeMoi() {
    setErreur('')
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync()
      if (!granted) {
        setErreur('Position refusée. Choisis une ville.')
        return
      }
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Low,
      })
      const ici = { lat: coords.latitude, lon: coords.longitude }
      setVille(null)
      setCentre(ici)
      void chercher(ici)
    } catch {
      setErreur(
        'Position introuvable. Vérifie que la localisation est activée, ou choisis une ville.',
      )
    }
  }

  async function rejoindre(matchId: string) {
    const fixer = (d: Demande) => setDemandes((avant) => ({ ...avant, [matchId]: d }))
    fixer({ type: 'envoi' })
    try {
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

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <Lien libelle="← Terrains" onPress={() => router.navigate('/terrains')} />
        <EnTetePage
          surtitre="À proximité"
          titre="Près de toi"
          accroche="Cherche un terrain ou une place dans un match, autour d’une ville ou de ta position."
        />

        <View style={styles.criteres}>
          <Choix
            libelle="Type de recherche"
            options={MODES}
            valeur={mode}
            surChoix={(m) => {
              setMode(m)
              void chercher(centre, m)
            }}
          />
          <Choix
            libelle="Ville"
            options={VILLES.map((v) => ({ valeur: v.nom as string, texte: v.nom }))}
            valeur={ville}
            surChoix={choisirVille}
          />
          <Choix
            libelle="Rayon"
            options={RAYONS.map((r) => ({ valeur: r as number, texte: `${r / 1000} km` }))}
            valeur={rayon}
            surChoix={(r) => {
              setRayon(r)
              void chercher(centre, mode, r)
            }}
          />
          <Bouton
            libelle="Autour de moi"
            variante="contour"
            desactive={occupe}
            onPress={() => void autourDeMoi()}
          />
          <Bouton
            libelle={occupe ? 'Recherche…' : 'Rechercher'}
            desactive={occupe}
            onPress={() => void chercher(centre)}
          />
          <Texte style={styles.petit}>
            Ta position est arrondie à environ 100 m avant la recherche et n’est pas enregistrée sur
            ton téléphone.
          </Texte>
        </View>

        {erreur ? <Alerte>{erreur}</Alerte> : null}
        {occupe && !resultats ? <Chargement texte="Recherche…" /> : null}
        {resultats?.liste.length === 0 ? (
          <Texte>Aucun résultat dans cette zone. Essaie un rayon plus grand.</Texte>
        ) : null}

        {resultats?.mode === 'terrains'
          ? resultats.liste.map((t) => (
              <View key={t.venueId} style={styles.resultat}>
                <Text style={styles.nom}>{t.name}</Text>
                <Texte>
                  {distance(t.distanceMeters)} · {formatMontant(t.pricePerHour)} / heure
                </Texte>
                {t.acceptsOnSitePayment ? (
                  <Text style={styles.option}>Paiement sur place possible</Text>
                ) : null}
                <Bouton
                  libelle="Voir les créneaux"
                  variante="contour"
                  onPress={() => router.push(`/terrains/${t.venueId}`)}
                />
              </View>
            ))
          : null}
        {resultats?.mode === 'matchs'
          ? resultats.liste.map((m) => {
              const demande = demandes[m.matchId]
              return (
                <View key={m.matchId} style={styles.resultat}>
                  <Text style={styles.nom}>{m.venueName}</Text>
                  <Texte>
                    {formatJour(m.startsAt)} · {formatHeure(m.startsAt)} ·{' '}
                    {distance(m.distanceMeters)}
                  </Texte>
                  <Text style={styles.option}>
                    {m.openSpots} {m.openSpots > 1 ? 'places ouvertes' : 'place ouverte'}
                  </Text>
                  {demande?.type === 'ok' ? (
                    <Info>Demande envoyée : l’organisateur doit accepter.</Info>
                  ) : (
                    <Bouton
                      libelle="Demander à rejoindre"
                      variante="contour"
                      desactive={demande?.type === 'envoi'}
                      onPress={() => void rejoindre(m.matchId)}
                    />
                  )}
                  {demande?.type === 'erreur' ? <Alerte>{demande.message}</Alerte> : null}
                </View>
              )
            })
          : null}
        {resultats && resultats.liste.length < resultats.total ? (
          <Lien
            libelle="Voir plus de résultats"
            desactive={occupe}
            onPress={() => void chercher(centre, resultats.mode, rayon, resultats.page + 1)}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { padding: 24, paddingBottom: 48, gap: 16 },
  criteres: { gap: 14, marginTop: 8 },
  petit: { fontSize: 13, lineHeight: 18 },
  resultat: {
    gap: 10,
    padding: 16,
    borderWidth: 1,
    borderColor: couleurs.ligne,
    backgroundColor: couleurs.surface,
  },
  nom: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 20 },
  option: { color: couleurs.citron, fontFamily: polices.texteGras, fontSize: 14 },
})
