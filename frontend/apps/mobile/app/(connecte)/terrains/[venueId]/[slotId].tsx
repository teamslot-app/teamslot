import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { formatChiffre, formatHeure, formatJour, formatMontant } from '../../../../src/format'
import { trouverTerrain, type Terrain } from '../../../../src/terrains/donnees'
import {
  calculerPrix,
  payerMatch,
  reserverCreneau,
  type Prix,
} from '../../../../src/terrains/reservation'
import { couleurs, polices } from '../../../../src/theme/jetons'
import { Alerte } from '../../../../src/ui/Alerte'
import { Bouton } from '../../../../src/ui/Bouton'
import { EnTetePage } from '../../../../src/ui/EnTetePage'
import { FeteBut, animationsPermises } from '../../../../src/ui/FeteBut'
import { Info } from '../../../../src/ui/Info'
import { Lien } from '../../../../src/ui/Lien'
import { Texte } from '../../../../src/ui/Texte'

type Envoi = { type: 'repos' } | { type: 'envoi' } | { type: 'erreur'; message: string }
type Paiement =
  | { type: 'choix' }
  | { type: 'envoi' }
  | { type: 'pas-pret' }
  | { type: 'erreur'; message: string }
  | { type: 'ok'; mode: 'online' | 'on-site' }

/**
 * Étapes 3 et 4, reprises du web (pages/Reservation.tsx, SCRUM-153) : équipements en option, « billet » avec le prix
 * calculé par le serveur, réservation (POST /matches), puis choix du paiement. Aucun montant n'est envoyé.
 */
export default function Reservation() {
  const {
    venueId = '',
    slotId = '',
    debut,
    fin,
  } = useLocalSearchParams<{ venueId: string; slotId: string; debut?: string; fin?: string }>()
  const [terrain, setTerrain] = useState<Terrain | 'inconnu' | null | undefined>(undefined)
  const [choix, setChoix] = useState<string[]>([])
  const [prix, setPrix] = useState<(Prix & { cle: string }) | null>(null)
  const [envoi, setEnvoi] = useState<Envoi>({ type: 'repos' })
  const [matchId, setMatchId] = useState<string | null>(null)
  const [paiement, setPaiement] = useState<Paiement>({ type: 'choix' })
  const [essai, setEssai] = useState(0)
  const [fete, setFete] = useState(false)
  const finirFete = useCallback(() => setFete(false), [])
  const cle = `${slotId}|${[...choix].sort().join(',')}`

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
    if (!terrainId || !slotId) return
    let actif = true // une réponse en retard ne doit pas écraser le prix du dernier choix
    calculerPrix(terrainId, slotId, choix).then((p) => {
      if (actif) setPrix({ ...p, cle })
    })
    return () => {
      actif = false
    }
  }, [terrainId, slotId, choix, cle, essai])

  if (terrain === 'inconnu' || !slotId) return <Redirect href="/terrains" />

  const courant = prix && prix.cle === cle ? prix : null
  const reserve = matchId !== null
  const verrouille = envoi.type === 'envoi' || reserve
  const fiche = terrain ?? null

  function basculer(id: string) {
    setChoix((avant) => (avant.includes(id) ? avant.filter((x) => x !== id) : [...avant, id]))
  }

  function reessayer() {
    if (terrain === null) setTerrain(undefined)
    setPrix(null)
    setEssai((n) => n + 1)
  }

  async function reserver() {
    if (!fiche || verrouille) return
    setEnvoi({ type: 'envoi' })
    const equipements = fiche.equipment.filter((e) => choix.includes(e.id)).map((e) => e.id)
    const resultat = await reserverCreneau(slotId, equipements)
    if (resultat.type === 'ok') {
      setMatchId(resultat.matchId)
      setEnvoi({ type: 'repos' })
    } else setEnvoi(resultat)
  }

  async function payer(mode: 'online' | 'on-site') {
    if (!matchId || paiement.type === 'envoi' || paiement.type === 'ok') return
    setPaiement({ type: 'envoi' })
    const resultat = await payerMatch(matchId, mode)
    if (resultat.type === 'ok') {
      setPaiement({ type: 'ok', mode })
      if (await animationsPermises()) setFete(true)
    } else if (resultat.type === 'stripe') {
      // La page Stripe est ouverte : la page du match attend la confirmation du serveur.
      setPaiement({ type: 'choix' })
      router.push({ pathname: '/matchs/[matchId]', params: { matchId, paiement: 'stripe' } })
    } else setPaiement(resultat)
  }

  const base = courant?.total
    ? { ...courant.total, amount: courant.total.amount - (courant.supplement?.amount ?? 0) }
    : null
  const horaire = debut && fin ? ` · ${formatHeure(debut)} – ${formatHeure(fin)}` : ''

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <Lien libelle="← Créneaux" onPress={() => router.back()} />
        <EnTetePage
          surtitre={reserve ? 'Étape 4 · Règle ton match' : 'Étape 3 · Confirme ta réservation'}
          titre="Réserver"
          accroche={`${fiche?.name ?? 'Terrain'}${horaire}`}
        />

        {terrain === null ? (
          <View style={styles.bloc}>
            <Alerte>Impossible de charger le terrain. Vérifie ta connexion.</Alerte>
            <Lien libelle="Réessayer" onPress={reessayer} />
          </View>
        ) : null}

        {fiche && fiche.equipment.length > 0 ? (
          <View style={styles.bloc}>
            <Text style={styles.legende}>Équipements en option</Text>
            {fiche.equipment.map((e) => {
              const coche = choix.includes(e.id)
              return (
                <Pressable
                  key={e.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: coche, disabled: verrouille }}
                  accessibilityLabel={`${e.name}, plus ${formatMontant(e.supplement)}`}
                  disabled={verrouille}
                  onPress={() => basculer(e.id)}
                  style={[styles.equipement, verrouille && styles.grise]}
                >
                  <View style={[styles.case, coche && styles.caseCochee]}>
                    {coche ? <Text style={styles.coche}>✓</Text> : null}
                  </View>
                  <Text style={styles.nomEquipement}>{e.name}</Text>
                  <Text style={[styles.supplement, coche && styles.citron]}>
                    + {formatChiffre(e.supplement)} {e.supplement.currency}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        ) : fiche ? (
          <Texte style={styles.bloc}>Ce terrain ne propose pas d’équipement en option.</Texte>
        ) : null}

        {fiche ? (
          <View style={styles.regles}>
            <Texte style={styles.petit}>
              {fiche.acceptsOnSitePayment
                ? '✓ Paiement sur place possible'
                : 'Paiement en ligne seulement'}
            </Texte>
            {fiche.annulationGratuiteHeures !== undefined ? (
              <Texte style={styles.petit}>
                Annulation gratuite jusqu’à {fiche.annulationGratuiteHeures} h avant le match
              </Texte>
            ) : null}
          </View>
        ) : null}

        <View style={styles.billet} accessibilityLabel="Ton billet">
          <View style={styles.billetHaut}>
            <Text style={styles.etiquette}>Ton billet</Text>
            <Text style={styles.grandeHeure}>{debut ? formatHeure(debut) : '—'}</Text>
            {debut ? <Texte style={styles.petit}>{majuscule(formatJour(debut))}</Texte> : null}
          </View>
          <View style={styles.billetBas}>
            {fiche && courant === null ? <Texte>Calcul du prix…</Texte> : null}
            {courant?.statut === 404 ? <Alerte>{"Ce créneau n'existe plus."}</Alerte> : null}
            {courant && courant.statut !== 404 && courant.total === null ? (
              <>
                <Alerte>Impossible de calculer le prix. Vérifie ta connexion.</Alerte>
                <Lien libelle="Réessayer" onPress={reessayer} />
              </>
            ) : null}
            {courant?.total && base ? (
              <>
                <View style={styles.ligne}>
                  <Texte style={styles.petit}>Créneau d’une heure</Texte>
                  <Texte style={styles.petit}>
                    {formatChiffre(base)} {base.currency}
                  </Texte>
                </View>
                {courant.supplement && courant.supplement.amount > 0 ? (
                  <View style={styles.ligne}>
                    <Texte style={styles.petit}>Équipements</Texte>
                    <Texte style={styles.petit}>
                      + {formatChiffre(courant.supplement)} {courant.supplement.currency}
                    </Texte>
                  </View>
                ) : null}
                <View style={[styles.ligne, styles.total]}>
                  <Text style={styles.etiquette}>Total</Text>
                  <Text style={styles.montantTotal}>{formatMontant(courant.total)}</Text>
                </View>
                <Texte style={styles.mini}>
                  Prix calculé par le serveur au moment de la réservation.
                </Texte>
              </>
            ) : null}
            {envoi.type === 'erreur' ? <Alerte>{envoi.message}</Alerte> : null}
            {!reserve ? (
              <Bouton
                libelle={envoi.type === 'envoi' ? 'Réservation…' : 'Réserver ce créneau'}
                desactive={verrouille || !courant?.total}
                onPress={reserver}
              />
            ) : null}
          </View>
        </View>

        {reserve && fiche ? (
          <View style={styles.match}>
            <Text accessibilityRole="header" style={styles.titreMatch}>
              Ton match
            </Text>
            {paiement.type === 'ok' ? (
              <Info>
                {paiement.mode === 'online'
                  ? 'Paiement effectué : ton match est confirmé.'
                  : 'Paiement sur place choisi : tu régleras au terrain, le gérant confirmera l’encaissement.'}
              </Info>
            ) : (
              <Info>Créneau réservé : match créé, en attente de paiement.</Info>
            )}
            {paiement.type !== 'ok' ? (
              <>
                <View style={styles.option}>
                  <Texte style={styles.petit}>
                    Le match est confirmé dès que le paiement est reçu.
                  </Texte>
                  <Bouton
                    libelle="Payer en ligne"
                    desactive={paiement.type === 'envoi'}
                    onPress={() => payer('online')}
                  />
                </View>
                {fiche.acceptsOnSitePayment ? (
                  <View style={styles.option}>
                    <Texte style={styles.petit}>
                      Tu règles au terrain ; le gérant confirme l’encaissement.
                    </Texte>
                    <Bouton
                      libelle="Payer sur place"
                      variante="contour"
                      desactive={paiement.type === 'envoi'}
                      onPress={() => payer('on-site')}
                    />
                  </View>
                ) : null}
              </>
            ) : null}
            {paiement.type === 'pas-pret' ? (
              <Texte>Le paiement se prépare encore. Réessaie dans quelques secondes.</Texte>
            ) : null}
            {paiement.type === 'erreur' ? <Alerte>{paiement.message}</Alerte> : null}
            <Lien libelle="Voir mon match →" onPress={() => router.push(`/matchs/${matchId}`)} />
            {paiement.type === 'ok' ? (
              <Lien
                libelle="Réserver un autre créneau"
                onPress={() => router.dismissTo('/terrains')}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {fete ? <FeteBut surFin={finirFete} /> : null}
    </SafeAreaView>
  )
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { padding: 24, paddingBottom: 48 },
  bloc: { marginTop: 32, gap: 12 },
  legende: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
  equipement: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: couleurs.nuitClaire,
  },
  grise: { opacity: 0.5 },
  case: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: couleurs.sauge,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caseCochee: { backgroundColor: couleurs.citron, borderColor: couleurs.citron },
  coche: { color: couleurs.encre, fontFamily: polices.texteGras, fontSize: 14, lineHeight: 18 },
  nomEquipement: { flex: 1, color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 17 },
  supplement: { color: couleurs.sauge, fontFamily: polices.texte, fontSize: 15 },
  citron: { color: couleurs.citron },
  regles: { marginTop: 24, gap: 4 },
  petit: { fontSize: 14, lineHeight: 20 },
  mini: { fontSize: 12, lineHeight: 18 },
  billet: { marginTop: 32, borderWidth: 1, borderColor: couleurs.nuitClaire },
  billetHaut: {
    padding: 20,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: couleurs.sauge,
  },
  etiquette: {
    color: couleurs.sauge,
    fontFamily: polices.texteGras,
    fontSize: 12,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
  },
  grandeHeure: { marginTop: 8, color: couleurs.papier, fontFamily: polices.titre, fontSize: 40 },
  billetBas: { padding: 20, gap: 12 },
  ligne: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  total: { marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: couleurs.nuitClaire },
  montantTotal: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 28 },
  match: {
    marginTop: 40,
    paddingTop: 32,
    gap: 16,
    borderTopWidth: 1,
    borderTopColor: couleurs.nuitClaire,
  },
  titreMatch: {
    color: couleurs.papier,
    fontFamily: polices.titre,
    fontSize: 28,
    textTransform: 'uppercase',
  },
  option: {
    gap: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: couleurs.nuitClaire,
  },
})
