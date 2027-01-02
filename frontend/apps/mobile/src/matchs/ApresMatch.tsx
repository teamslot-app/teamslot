import type { MatchComponents } from '@teamslot/shared'
import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { api } from '../api'
import { formatHeure, formatJour } from '../format'
import { couleurs, polices } from '../theme/jetons'
import { Alerte } from '../ui/Alerte'
import { Bouton } from '../ui/Bouton'
import { Champ } from '../ui/Champ'
import { Info } from '../ui/Info'
import { Lien } from '../ui/Lien'
import { Texte } from '../ui/Texte'
import type { Joueur } from '../joueurs/resumes'
import { INDISPONIBLE, messageServeur } from './commun'

type Participant = MatchComponents['schemas']['Participant']
type Etat = MatchComponents['schemas']['CompetitionState']
type Envoi = { type: 'repos' } | { type: 'envoi' } | { type: 'erreur'; message: string }

const JOUEURS: Participant['status'][] = ['INVITED', 'CONFIRMED']

/** Nom affiché d'un participant : surnom, « Toi », ou numéro dans la liste si les surnoms n'ont pas pu être lus. */
function nomDuJoueur(p: Participant, index: number, moi: string | null, surnom?: string): string {
  if (p.guestName) return p.guestName
  if (moi && p.userId === moi) return 'Toi'
  return surnom ?? `Joueur ${String(index + 1).padStart(2, '0')}`
}

type Props = {
  matchId: string
  participants: Participant[] | null
  /** Surnom des joueurs avec compte, par identifiant. */
  resumes: Map<string, Joueur>
  /** Change quand la page se relit. */
  rechargement: number
  rubrique: (titre: string, contenu: ReactNode) => ReactNode
}

/**
 * Après le match sur mobile (SCRUM-165, SCRUM-166), reprise du web (matchs/ApresMatch.tsx) : score, vote du joueur
 * du match et absents, lus par GET /matches/{id}/competition. Le serveur dit ce que je peux faire (canSubmitResult,
 * canVote, canReportNoShows). Rien ne s'affiche s'il refuse la lecture ou ne répond pas.
 */
export function ApresMatch({ matchId, participants, resumes, rechargement, rubrique }: Props) {
  const [etat, setEtat] = useState<Etat | null>(null)
  // Heure de la lecture : le rendu ne lit jamais l'horloge.
  const [luA, setLuA] = useState(0)
  const [moi, setMoi] = useState<string | null>(null)
  const [relire, setRelire] = useState(0)
  const [scoreA, setScoreA] = useState('')
  const [scoreB, setScoreB] = useState('')
  const [candidat, setCandidat] = useState('')
  const [absents, setAbsents] = useState<string[]>([])
  const [confirmerAbsents, setConfirmerAbsents] = useState(false)
  const [envoiScore, setEnvoiScore] = useState<Envoi>({ type: 'repos' })
  const [envoiVote, setEnvoiVote] = useState<Envoi>({ type: 'repos' })
  const [envoiAbsents, setEnvoiAbsents] = useState<Envoi>({ type: 'repos' })

  useEffect(() => {
    let actif = true
    api()
      .match.GET('/api/v1/matches/{id}/competition', { params: { path: { id: matchId } } })
      .then(({ data }) => {
        if (!actif) return
        setEtat(data ?? null)
        setLuA(Date.now())
      })
      .catch(() => {
        if (actif) setEtat(null)
      })
    return () => {
      actif = false
    }
  }, [matchId, rechargement, relire])

  useEffect(() => {
    let actif = true
    api()
      .identity.GET('/api/v1/users/me')
      .then(({ data }) => {
        if (actif) setMoi(data?.id ?? null)
      })
      .catch(() => undefined)
    return () => {
      actif = false
    }
  }, [])

  if (!etat) return null

  const client = api()
  const joueurs = (participants ?? []).filter((p) => JOUEURS.includes(p.status))
  const nom = (id: string) => {
    const i = joueurs.findIndex((p) => p.id === id)
    if (i < 0) return 'un joueur'
    return nomDuJoueur(joueurs[i], i, moi, resumes.get(joueurs[i].userId ?? '')?.displayName)
  }
  const chemin = { params: { path: { id: matchId } } }

  async function envoyer(
    fixer: (e: Envoi) => void,
    appel: () => Promise<{ error?: unknown; response: Response }>,
    succes: () => void,
  ) {
    fixer({ type: 'envoi' })
    try {
      const { error, response } = await appel()
      if (response.ok) {
        fixer({ type: 'repos' })
        succes()
        setRelire((n) => n + 1)
      } else fixer({ type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      fixer({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  function saisirScore() {
    const valide = (texte: string) => /^\d{1,2}$/.test(texte)
    if (!valide(scoreA) || !valide(scoreB) || envoiScore.type === 'envoi') return
    const body = { scoreA: Number(scoreA), scoreB: Number(scoreB) }
    envoyer(
      setEnvoiScore,
      () => client.match.POST('/api/v1/matches/{id}/result', { ...chemin, body }),
      () => {
        setScoreA('')
        setScoreB('')
      },
    )
  }

  function voter() {
    if (candidat === '' || envoiVote.type === 'envoi') return
    envoyer(
      setEnvoiVote,
      () =>
        client.match.POST('/api/v1/matches/{id}/mvp-votes', {
          ...chemin,
          body: { candidateParticipantId: candidat },
        }),
      () => setCandidat(''),
    )
  }

  function signalerAbsents() {
    if (absents.length === 0 || envoiAbsents.type === 'envoi') return
    envoyer(
      setEnvoiAbsents,
      () =>
        client.match.POST('/api/v1/matches/{id}/no-shows', {
          ...chemin,
          body: { participantIds: absents },
        }),
      () => {
        setAbsents([])
        setConfirmerAbsents(false)
      },
    )
  }

  const pasCommence =
    !etat.voteOpen && !etat.voteClosed && new Date(etat.voteOpensAt).getTime() > luA
  if (pasCommence) {
    return rubrique(
      'Après le match',
      <Texte>
        Score, vote du joueur du match et absents s’ouvrent au coup d’envoi,{' '}
        {formatJour(etat.voteOpensAt)} à {formatHeure(etat.voteOpensAt)}.
      </Texte>,
    )
  }

  const candidats = joueurs.filter((p) => !(moi && p.userId === moi))
  const r = etat.result
  const fermeture = `${formatJour(etat.voteClosesAt)} à ${formatHeure(etat.voteClosesAt)}`

  return (
    <>
      {rubrique(
        'Score',
        <>
          {r?.status === 'CONFIRMED' ? (
            <View style={styles.ligne}>
              <Text style={styles.score}>
                {r.scoreA} – {r.scoreB}
              </Text>
              <Text style={styles.etiquette}>confirmé</Text>
            </View>
          ) : null}
          {r?.status === 'SUBMITTED' ? (
            <Text style={styles.texteFort}>
              Score saisi : {r.scoreA} – {r.scoreB}, en attente de l’autre capitaine.
            </Text>
          ) : null}
          {r?.status === 'DISPUTED' ? (
            <Alerte>
              Les deux capitaines ont saisi des scores différents : corrigez votre saisie.
            </Alerte>
          ) : null}
          {!r && !etat.canSubmitResult ? <Texte>Pas encore de score.</Texte> : null}
          {etat.canSubmitResult ? (
            <View style={styles.formulaire}>
              <View style={styles.ligne}>
                <View style={styles.flex}>
                  <Champ
                    libelle="Côté A"
                    keyboardType="number-pad"
                    maxLength={2}
                    value={scoreA}
                    onChangeText={setScoreA}
                  />
                </View>
                <View style={styles.flex}>
                  <Champ
                    libelle="Côté B"
                    keyboardType="number-pad"
                    maxLength={2}
                    value={scoreB}
                    onChangeText={setScoreB}
                  />
                </View>
              </View>
              <Bouton
                libelle={envoiScore.type === 'envoi' ? 'Envoi…' : 'Enregistrer le score'}
                desactive={envoiScore.type === 'envoi'}
                onPress={saisirScore}
              />
            </View>
          ) : null}
          {envoiScore.type === 'erreur' ? <Alerte>{envoiScore.message}</Alerte> : null}
        </>,
      )}

      {rubrique(
        'Joueur du match',
        <>
          {etat.voteClosed ? (
            etat.mvpParticipantIds.length > 0 ? (
              <Text style={styles.texteFort}>
                🏆 {etat.mvpParticipantIds.length > 1 ? 'Ex æquo : ' : 'MVP : '}
                {etat.mvpParticipantIds.map(nom).join(', ')}
              </Text>
            ) : (
              <Texte>Vote terminé, sans élu.</Texte>
            )
          ) : null}
          {!etat.voteClosed && etat.myVoteParticipantId ? (
            <Info>{`Tu as voté pour ${nom(etat.myVoteParticipantId)}. Résultat ${fermeture}.`}</Info>
          ) : null}
          {etat.canVote && candidats.length > 0 ? (
            <View accessibilityRole="radiogroup" style={styles.formulaire}>
              <Texte>Une seule voix, pas pour toi-même. Vote ouvert jusqu’au {fermeture}.</Texte>
              {candidats.map((p) => (
                <Choix
                  key={p.id}
                  role="radio"
                  libelle={nom(p.id)}
                  coche={candidat === p.id}
                  onPress={() => setCandidat(p.id)}
                />
              ))}
              <Bouton
                libelle={envoiVote.type === 'envoi' ? 'Envoi…' : 'Voter'}
                desactive={candidat === '' || envoiVote.type === 'envoi'}
                onPress={voter}
              />
            </View>
          ) : null}
          {etat.canVote && candidats.length === 0 ? (
            <Texte>Aucun autre joueur à élire.</Texte>
          ) : null}
          {!etat.voteOpen && !etat.voteClosed && !etat.myVoteParticipantId ? (
            <Texte>Le vote est fermé.</Texte>
          ) : null}
          {envoiVote.type === 'erreur' ? <Alerte>{envoiVote.message}</Alerte> : null}
        </>,
      )}

      {etat.canReportNoShows || etat.noShowParticipantIds.length > 0
        ? rubrique(
            'Absents',
            <>
              {etat.noShowParticipantIds.length > 0 ? (
                <Text style={styles.texteFort}>
                  Signalés absents : {etat.noShowParticipantIds.map(nom).join(', ')}.
                </Text>
              ) : null}
              {etat.canReportNoShows ? (
                <View style={styles.formulaire}>
                  <Texte>
                    Coche les joueurs qui ne sont pas venus. Une seule fois, avant le score : ils ne
                    compteront pas comme ayant joué.
                  </Texte>
                  {joueurs.map((p) => (
                    <Choix
                      key={p.id}
                      role="checkbox"
                      libelle={nom(p.id)}
                      coche={absents.includes(p.id)}
                      onPress={() =>
                        setAbsents((a) =>
                          a.includes(p.id) ? a.filter((x) => x !== p.id) : [...a, p.id],
                        )
                      }
                    />
                  ))}
                  {confirmerAbsents ? (
                    <View accessibilityLabel="Confirmer les absents" style={styles.formulaire}>
                      <Text style={styles.texteFort}>
                        Signaler {absents.length} absent{absents.length > 1 ? 's' : ''} ? Impossible
                        à modifier ensuite.
                      </Text>
                      <Bouton
                        libelle="Oui, signaler"
                        desactive={envoiAbsents.type === 'envoi'}
                        onPress={signalerAbsents}
                      />
                      <Lien libelle="Non" onPress={() => setConfirmerAbsents(false)} />
                    </View>
                  ) : (
                    <Lien
                      libelle="Signaler les absents"
                      desactive={absents.length === 0}
                      onPress={() => setConfirmerAbsents(true)}
                    />
                  )}
                </View>
              ) : null}
              {envoiAbsents.type === 'erreur' ? <Alerte>{envoiAbsents.message}</Alerte> : null}
            </>,
          )
        : null}
    </>
  )
}

/** Case à cocher ou bouton radio, assez grand pour le doigt (48 points). */
function Choix({
  role,
  libelle,
  coche,
  onPress,
}: {
  role: 'radio' | 'checkbox'
  libelle: string
  coche: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={libelle}
      accessibilityState={{ checked: coche }}
      onPress={onPress}
      style={styles.choix}
    >
      <View
        style={[styles.marque, role === 'radio' && styles.rond, coche && styles.marqueCochee]}
      />
      <Text style={styles.texteFort}>{libelle}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  formulaire: { gap: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  score: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 40 },
  etiquette: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  texteFort: { color: couleurs.papier, fontFamily: polices.texteMoyen, fontSize: 16 },
  choix: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  marque: { width: 22, height: 22, borderWidth: 2, borderColor: couleurs.sauge },
  rond: { borderRadius: 11 },
  marqueCochee: { backgroundColor: couleurs.citron, borderColor: couleurs.citron },
})
