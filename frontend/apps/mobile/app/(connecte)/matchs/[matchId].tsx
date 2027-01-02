import type { MatchComponents, PaymentComponents } from '@teamslot/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState, type ReactNode } from 'react'
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../../src/api'
import { fonctions } from '../../../src/fonctions'
import { formatChiffre, formatHeure, formatJour } from '../../../src/format'
import { Avatar } from '../../../src/joueurs/Avatar'
import { RechercheJoueur } from '../../../src/joueurs/RechercheJoueur'
import { useResumes, type Joueur } from '../../../src/joueurs/resumes'
import { ApresMatch } from '../../../src/matchs/ApresMatch'
import { Defi } from '../../../src/matchs/Defi'
import { INDISPONIBLE, messageServeur, STATUTS, type Match } from '../../../src/matchs/commun'
import { Repartition } from '../../../src/matchs/Repartition'
import { resumeStats, useStatsJoueurs } from '../../../src/matchs/statsJoueurs'
import { payerEnLigne } from '../../../src/matchs/paiementEnLigne'
import { trouverTerrain, type Terrain } from '../../../src/terrains/donnees'
import { couleurs, polices } from '../../../src/theme/jetons'
import { Alerte } from '../../../src/ui/Alerte'
import { Bouton } from '../../../src/ui/Bouton'
import { Champ } from '../../../src/ui/Champ'
import { EnTetePage } from '../../../src/ui/EnTetePage'
import { Info } from '../../../src/ui/Info'
import { Lien } from '../../../src/ui/Lien'
import { Texte } from '../../../src/ui/Texte'

type Participant = MatchComponents['schemas']['Participant']
type Paiement = PaymentComponents['schemas']['Payment']
type DemandeRejoindre = MatchComponents['schemas']['JoinRequest']
// statut 0 : le serveur n'a pas répondu
type Lecture<T> = { statut: number; donnees: T | null }
type Action =
  { type: 'repos' } | { type: 'envoi' } | { type: 'ok' } | { type: 'erreur'; message: string }

const LIBELLES: Record<Paiement['status'], string> = {
  PENDING: 'en attente',
  COMPLETED: 'payé en ligne',
  ON_SITE_ACCEPTED: 'à régler sur place',
  COLLECTED: 'encaissé sur place',
  FAILED: 'échoué',
  REFUNDED: 'remboursé',
}
// Un paiement accepté confirme le match (payment.completed ou payment.on_site_accepted, puis match.confirmed).
const PAYE: string[] = ['COMPLETED', 'ON_SITE_ACCEPTED', 'COLLECTED']
const UNE_HEURE = 60 * 60 * 1000
// Après la page Stripe, le statut est relu toutes les 4 s pendant 5 minutes au plus, seulement au premier plan.
const RELECTURE_MS = 4000
const RELECTURES_MAX = 75

async function lire<T>(
  appel: () => Promise<{ data?: T; response: Response }>,
): Promise<Lecture<T>> {
  try {
    const { data, response } = await appel()
    return { statut: response.status, donnees: data ?? null }
  } catch {
    return { statut: 0, donnees: null }
  }
}

/**
 * Page d'un match, reprise du web (pages/PageMatch.tsx, SCRUM-154). Le serveur décide de tout : un match auquel je
 * ne participe pas répond 404, et les actions d'organisateur répondent 403 aux autres. Les rubriques
 * d'organisateur ne s'affichent que si le serveur m'a donné les demandes pour rejoindre (200).
 */
export default function PageMatch() {
  const { matchId = '', paiement: origine } = useLocalSearchParams<{
    matchId: string
    paiement?: string
  }>()
  const [match, setMatch] = useState<Lecture<Match> | null>(null)
  const [terrain, setTerrain] = useState<Terrain | null>(null)
  const [rechargement, setRechargement] = useState(0)
  const [participants, setParticipants] = useState<Lecture<Participant[]> | null>(null)
  const [paiement, setPaiement] = useState<Lecture<Paiement> | null>(null)
  const [demandes, setDemandes] = useState<Lecture<DemandeRejoindre[]> | null>(null)
  const [inscrit, setInscrit] = useState<Joueur | null>(null)
  const [sansCompte, setSansCompte] = useState(false)
  const [surnom, setSurnom] = useState('')
  const [ajout, setAjout] = useState<Action>({ type: 'repos' })
  const [reglement, setReglement] = useState<Action>({
    type: origine === 'stripe' ? 'ok' : 'repos',
  })
  const [places, setPlaces] = useState('')
  const [ouverture, setOuverture] = useState<Action>({ type: 'repos' })
  const [acceptation, setAcceptation] = useState<Action>({ type: 'repos' })
  const [annulation, setAnnulation] = useState<'repos' | 'confirmer' | 'envoi' | 'fait'>('repos')
  const [erreurAnnulation, setErreurAnnulation] = useState<string | null>(null)
  const [ouvertA] = useState(() => Date.now()) // le tirage des équipes se fait avant le match

  useEffect(() => {
    let actif = true // une réponse en retard ne doit pas écraser la plus récente
    const client = api()
    const chemin = { params: { path: { id: matchId } } }
    lire(() => client.match.GET('/api/v1/matches/{id}', chemin)).then((m) => {
      if (!actif) return
      setMatch(m)
      if (m.donnees?.venueId)
        trouverTerrain(m.donnees.venueId).then((t) => {
          if (actif) setTerrain(t && t !== 'inconnu' ? t : null)
        })
    })
    lire(() => client.match.GET('/api/v1/matches/{id}/participants', chemin)).then((p) => {
      if (actif) setParticipants(p)
    })
    lire(() => client.match.GET('/api/v1/matches/{id}/join-requests', chemin)).then((d) => {
      if (actif) setDemandes(d)
    })
    lire(() =>
      client.payment.GET('/api/v1/payments/{matchId}', { params: { path: { matchId } } }),
    ).then((p) => {
      if (actif) setPaiement(p)
    })
    return () => {
      actif = false
    }
  }, [matchId, rechargement])

  const attendPaiement =
    reglement.type === 'ok' && paiement?.donnees != null && !PAYE.includes(paiement.donnees.status)

  useEffect(() => {
    if (!attendPaiement) return
    let actif = true
    let relectures = 0
    const minuteur = setInterval(() => {
      if (AppState.currentState === 'background') return
      if (++relectures > RELECTURES_MAX) {
        clearInterval(minuteur)
        return
      }
      lire(() =>
        api().payment.GET('/api/v1/payments/{matchId}', { params: { path: { matchId } } }),
      ).then((p) => {
        if (actif && p.donnees && PAYE.includes(p.donnees.status)) setRechargement((n) => n + 1)
      })
    }, RELECTURE_MS)
    return () => {
      actif = false
      clearInterval(minuteur)
    }
  }, [attendPaiement, matchId])

  const idsJoueurs = [
    ...(participants?.donnees ?? []).flatMap((p) => (p.userId ? [p.userId] : [])),
    ...(demandes?.donnees ?? []).map((d) => d.userId),
  ]
  const stats = useStatsJoueurs(idsJoueurs)
  const resumes = useResumes(idsJoueurs)

  if (match === null) return <Cadre accroche="Chargement du match…" />
  if (!match.donnees)
    return (
      <Cadre accroche="Le match n’a pas pu être affiché.">
        <View style={styles.rubrique}>
          <Alerte>
            {match.statut === 404
              ? 'Match introuvable, ou tu n’y participes pas.'
              : 'Impossible de charger le match. Réessaie dans un instant.'}
          </Alerte>
        </View>
      </Cadre>
    )

  const m = match.donnees
  const organisateur = demandes?.statut === 200
  const statutPaiement = paiement?.donnees?.status
  const confirme = statutPaiement !== undefined && PAYE.includes(statutPaiement)
  const annule = annulation === 'fait' || m.status === 'CANCELLED'
  const statutAffiche = annule ? 'Annulé' : confirme ? 'Confirmé' : (STATUTS[m.status] ?? m.status)
  const client = api()
  const chemin = { params: { path: { id: matchId } } }
  /** Surnom de l'invité ou du joueur inscrit ; « Joueur avec compte » s'il n'a pas pu être lu. */
  const nomJoueur = (invite: string | null | undefined, id: string | null | undefined) =>
    invite ?? (id ? resumes.get(id)?.displayName : undefined) ?? 'Joueur avec compte'
  const recharger = () => setRechargement((n) => n + 1)

  async function agir(
    action: Action,
    fixer: (a: Action) => void,
    appel: () => Promise<{ error?: unknown; response: Response }>,
    succes: () => void,
  ) {
    if (action.type === 'envoi') return
    fixer({ type: 'envoi' })
    try {
      const { error, response } = await appel()
      if (response.ok) {
        fixer({ type: 'ok' })
        succes()
      } else fixer({ type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      fixer({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  function ajouter() {
    const nom = surnom.trim()
    if (nom === '') return
    // ni téléphone ni e-mail pour un invité
    agir(
      ajout,
      setAjout,
      () =>
        client.match.POST('/api/v1/matches/{id}/participants', {
          ...chemin,
          body: { guestName: nom },
        }),
      () => {
        setSurnom('')
        recharger()
      },
    )
  }

  function ajouterInscrit() {
    if (!inscrit) return
    const body = { userId: inscrit.id }
    agir(
      ajout,
      setAjout,
      () => client.match.POST('/api/v1/matches/{id}/participants', { ...chemin, body }),
      () => {
        setInscrit(null)
        recharger()
      },
    )
  }

  function ouvrirPlaces() {
    const nombre = Number(places)
    if (!Number.isInteger(nombre) || nombre < 1) return
    agir(
      ouverture,
      setOuverture,
      () =>
        client.match.POST('/api/v1/matches/{id}/open-spots', {
          ...chemin,
          body: { openSpots: nombre },
        }),
      () => {
        setPlaces('')
        recharger()
      },
    )
  }

  function accepter(userId: string) {
    agir(
      acceptation,
      setAcceptation,
      () =>
        client.match.POST('/api/v1/matches/{id}/join-requests/{userId}/accept', {
          params: { path: { id: matchId, userId } },
        }),
      recharger,
    )
  }

  function regler(mode: 'online' | 'on-site') {
    // Aucun corps, donc aucun montant : le serveur connaît le prix.
    const p = { params: { path: { matchId } } }
    agir(
      reglement,
      setReglement,
      () =>
        mode === 'online'
          ? payerEnLigne(matchId)
          : client.payment.POST('/api/v1/payments/{matchId}/on-site', p),
      recharger,
    )
  }

  async function annuler() {
    if (annulation === 'envoi') return
    setAnnulation('envoi')
    setErreurAnnulation(null)
    try {
      const { error, response } = await client.match.POST('/api/v1/matches/{id}/cancel', chemin)
      if (response.ok) setAnnulation('fait')
      else {
        setAnnulation('repos')
        setErreurAnnulation(messageServeur(response.status, error))
      }
    } catch {
      setAnnulation('repos')
      setErreurAnnulation(INDISPONIBLE)
    }
  }

  const fin = m.startsAt ? new Date(new Date(m.startsAt).getTime() + UNE_HEURE).toISOString() : null
  const joueurs = participants?.donnees ?? null
  const aVenir = m.startsAt != null && new Date(m.startsAt).getTime() > ouvertA
  const horaire =
    m.startsAt && fin
      ? ` · ${formatJour(m.startsAt)}, ${formatHeure(m.startsAt)} – ${formatHeure(fin)}`
      : ''
  const resume = [
    m.totalPrice ? `${formatChiffre(m.totalPrice)} ${m.totalPrice.currency}` : null,
    joueurs ? `${joueurs.length}/${m.maxPlayers ?? 10} joueurs inscrits` : null,
    m.openSpots > 0
      ? `${m.openSpots} ${m.openSpots > 1 ? 'places ouvertes' : 'place ouverte'}`
      : null,
  ].filter(Boolean)

  return (
    <Cadre
      surtitre={`Match · ${statutAffiche}`}
      accroche={`${terrain?.name ?? 'Terrain'}${horaire}`}
    >
      {resume.length > 0 ? <Texte style={styles.resume}>{resume.join(' · ')}</Texte> : null}

      {fonctions.discussions ? (
        <Lien
          libelle="Discussion du match"
          onPress={() => router.push(`/matchs/discussion/${matchId}`)}
        />
      ) : null}

      <Rubrique titre="Les joueurs">
        {participants === null ? <Texte>Chargement…</Texte> : null}
        {participants && participants.donnees === null ? (
          <Alerte>Impossible de charger les participants.</Alerte>
        ) : null}
        {participants?.donnees?.length === 0 ? (
          <Texte>Personne d’autre pour l’instant.</Texte>
        ) : null}
        {participants?.donnees?.map((p, i) => (
          <View key={p.id} style={styles.joueur}>
            <Text style={styles.numero}>{String(i + 1).padStart(2, '0')}</Text>
            {p.userId && resumes.has(p.userId) ? (
              <Avatar
                id={p.userId}
                nom={resumes.get(p.userId)!.displayName}
                aUnePhoto={resumes.get(p.userId)!.hasPhoto}
              />
            ) : null}
            <View style={styles.flex}>
              <Text style={styles.nomJoueur}>{nomJoueur(p.guestName, p.userId)}</Text>
              <Text style={styles.typeJoueur}>
                {p.guestName ? 'invité' : 'compte TeamSlot'}
                {p.side ? ` · côté ${p.side}` : ''}
              </Text>
              {p.userId && stats.has(p.userId) ? (
                <Texte style={styles.stats}>{resumeStats(stats.get(p.userId)!)}</Texte>
              ) : null}
            </View>
          </View>
        ))}
        {organisateur && !annule ? (
          <View style={styles.formulaire}>
            <RechercheJoueur
              libelle="Ajouter un joueur TeamSlot"
              exclus={(joueurs ?? []).flatMap((p) => (p.userId ? [p.userId] : []))}
              choix={inscrit}
              surChoix={setInscrit}
            />
            {inscrit ? (
              <Bouton
                libelle={ajout.type === 'envoi' ? 'Ajout…' : `Ajouter ${inscrit.displayName}`}
                variante="contour"
                desactive={ajout.type === 'envoi'}
                onPress={ajouterInscrit}
              />
            ) : null}
            <Lien libelle="Mon ami n’a pas de compte" onPress={() => setSansCompte((v) => !v)} />
            {sansCompte ? (
              <>
                <Champ
                  libelle="Surnom d’un ami"
                  maxLength={40}
                  value={surnom}
                  onChangeText={setSurnom}
                  aide="Un ami sans compte : seul son surnom est gardé, ni téléphone ni e-mail."
                />
                <Lien
                  libelle={ajout.type === 'envoi' ? 'Ajout…' : 'Ajouter cet ami'}
                  desactive={ajout.type === 'envoi' || surnom.trim() === ''}
                  onPress={ajouter}
                />
              </>
            ) : null}
            {ajout.type === 'erreur' ? <Alerte>{ajout.message}</Alerte> : null}
            {ajout.type === 'ok' ? <Info>Ami ajouté.</Info> : null}
          </View>
        ) : null}
      </Rubrique>

      {!annule && organisateur && aVenir && joueurs && (confirme || m.status === 'CONFIRMED') ? (
        <Repartition
          matchId={matchId}
          participants={joueurs}
          surReparti={recharger}
          rubrique={(titre, contenu) => <Rubrique titre={titre}>{contenu}</Rubrique>}
        />
      ) : null}

      {organisateur ? (
        <Rubrique titre="Compléter mon groupe">
          {!annule ? (
            <View style={styles.formulaire}>
              <Champ
                libelle="Places à ouvrir"
                keyboardType="number-pad"
                maxLength={2}
                value={places}
                onChangeText={setPlaces}
              />
              <Lien
                libelle={ouverture.type === 'envoi' ? 'Ouverture…' : 'Ouvrir des places'}
                desactive={ouverture.type === 'envoi'}
                onPress={ouvrirPlaces}
              />
            </View>
          ) : null}
          {ouverture.type === 'erreur' ? <Alerte>{ouverture.message}</Alerte> : null}
          {ouverture.type === 'ok' ? (
            <Info>Places ouvertes : d’autres joueurs peuvent demander à venir.</Info>
          ) : null}

          <Text accessibilityRole="header" style={styles.sousTitre}>
            Demandes pour rejoindre
          </Text>
          {demandes?.donnees?.length === 0 ? <Texte>Aucune demande pour l’instant.</Texte> : null}
          {demandes?.donnees?.map((d) => (
            <View key={d.userId} style={styles.demande}>
              <View style={styles.flex}>
                <Texte>
                  {nomJoueur(null, d.userId)} · demande à {formatHeure(d.requestedAt)}
                </Texte>
                {stats.has(d.userId) ? (
                  <Texte style={styles.stats}>{resumeStats(stats.get(d.userId)!)}</Texte>
                ) : null}
              </View>
              {!annule ? (
                <Lien
                  libelle="Accepter"
                  desactive={acceptation.type === 'envoi'}
                  onPress={() => accepter(d.userId)}
                />
              ) : null}
            </View>
          ))}
          {acceptation.type === 'erreur' ? <Alerte>{acceptation.message}</Alerte> : null}
          {acceptation.type === 'ok' ? <Info>Joueur ajouté au match.</Info> : null}
        </Rubrique>
      ) : null}

      {!annule && organisateur ? (
        <Defi
          matchId={matchId}
          rechargement={rechargement}
          rubrique={(titre, contenu) => <Rubrique titre={titre}>{contenu}</Rubrique>}
        />
      ) : null}

      {!annule ? (
        <ApresMatch
          matchId={matchId}
          participants={joueurs}
          resumes={resumes}
          rechargement={rechargement}
          rubrique={(titre, contenu) => <Rubrique titre={titre}>{contenu}</Rubrique>}
        />
      ) : null}

      {paiement && paiement.statut !== 403 ? (
        <Rubrique titre="Paiement">
          {paiement.donnees ? (
            <Text style={styles.paiement}>
              {confirme ? '■' : '□'} Paiement : {LIBELLES[paiement.donnees.status]}
            </Text>
          ) : null}
          {paiement.statut === 404 ? (
            <>
              <Texte>Le paiement se prépare…</Texte>
              <Lien libelle="Actualiser" onPress={recharger} />
            </>
          ) : null}
          {paiement.donnees === null && paiement.statut !== 404 ? (
            <Alerte>Impossible de lire le paiement.</Alerte>
          ) : null}
          {paiement.donnees && !annule && !confirme ? (
            <>
              <Bouton
                libelle="Payer en ligne"
                desactive={reglement.type === 'envoi'}
                onPress={() => regler('online')}
              />
              {terrain?.acceptsOnSitePayment ? (
                <Bouton
                  libelle="Payer sur place"
                  variante="contour"
                  desactive={reglement.type === 'envoi'}
                  onPress={() => regler('on-site')}
                />
              ) : null}
            </>
          ) : null}
          {reglement.type === 'ok' && !confirme ? (
            <>
              <Info>
                Après le paiement sur la page Stripe, reviens ici : la confirmation arrive en
                quelques secondes.
              </Info>
              <Lien libelle="Actualiser" onPress={recharger} />
            </>
          ) : null}
          {reglement.type === 'erreur' ? <Alerte>{reglement.message}</Alerte> : null}
        </Rubrique>
      ) : null}

      {organisateur ? (
        <Rubrique titre="Annuler">
          {annule ? (
            <Info>
              Match annulé. Le créneau sera libéré ; un paiement en ligne déjà effectué sera
              remboursé.
            </Info>
          ) : annulation === 'confirmer' || annulation === 'envoi' ? (
            <View accessibilityLabel="Confirmer l’annulation" style={styles.formulaire}>
              <Text style={styles.question}>Annuler ce match ?</Text>
              <Bouton libelle="Oui, annuler" desactive={annulation === 'envoi'} onPress={annuler} />
              <Lien libelle="Non, le garder" onPress={() => setAnnulation('repos')} />
            </View>
          ) : (
            <Lien libelle="Annuler le match" onPress={() => setAnnulation('confirmer')} />
          )}
          {erreurAnnulation ? <Alerte>{erreurAnnulation}</Alerte> : null}
        </Rubrique>
      ) : null}
    </Cadre>
  )
}

function Cadre({
  surtitre = 'Match',
  accroche,
  children,
}: {
  surtitre?: string
  accroche: string
  children?: ReactNode
}) {
  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        <Lien libelle="← Mes matchs" onPress={() => router.navigate('/matchs')} />
        <EnTetePage surtitre={surtitre} titre="Ton match" accroche={accroche} />
        {children}
      </ScrollView>
    </SafeAreaView>
  )
}

/** Une rubrique de l'écran : petit titre en capitales citron, comme les surtitres. */
function Rubrique({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={styles.rubrique}>
      <Text accessibilityRole="header" style={styles.titreRubrique}>
        {titre}
      </Text>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { padding: 24, paddingBottom: 48 },
  resume: { marginTop: 16, fontSize: 14 },
  rubrique: { marginTop: 36, gap: 14 },
  titreRubrique: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
  joueur: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderBottomWidth: 1,
    borderBottomColor: couleurs.nuitClaire,
  },
  numero: { color: couleurs.sauge, opacity: 0.5, fontFamily: polices.titre, fontSize: 22 },
  nomJoueur: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 16 },
  typeJoueur: {
    color: couleurs.sauge,
    fontFamily: polices.texte,
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  stats: { fontSize: 13, lineHeight: 18 },
  formulaire: { gap: 10 },
  sousTitre: { marginTop: 8, color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 16 },
  demande: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  paiement: { color: couleurs.papier, fontFamily: polices.texteMoyen, fontSize: 16 },
  question: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 16 },
})
