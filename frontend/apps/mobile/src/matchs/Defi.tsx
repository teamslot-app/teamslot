import type { MatchComponents, TeamComponents } from '@teamslot/shared'
import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { api } from '../api'
import { couleurs, polices } from '../theme/jetons'
import { Alerte } from '../ui/Alerte'
import { Bouton } from '../ui/Bouton'
import { Info } from '../ui/Info'
import { Texte } from '../ui/Texte'
import { INDISPONIBLE, messageServeur } from './commun'

type Etat = MatchComponents['schemas']['CompetitionState']
type Equipe = TeamComponents['schemas']['Team']
type Envoi = { type: 'repos' } | { type: 'envoi' } | { type: 'erreur'; message: string }

type Props = {
  matchId: string
  rechargement: number
  rubrique: (titre: string, contenu: ReactNode) => ReactNode
}

async function nomEquipe(id: string, miennes: Equipe[]): Promise<string> {
  const mienne = miennes.find((e) => e.id === id)
  if (mienne) return mienne.name
  try {
    const { data } = await api().team.GET('/api/v1/teams/{id}', { params: { path: { id } } })
    return data?.name ?? 'une équipe'
  } catch {
    return 'une équipe'
  }
}

/**
 * Défi entre équipes sur la fiche du match (SCRUM-168), comme le web (matchs/Defi.tsx) : l'organisateur capitaine
 * lance un défi public, puis l'écran montre où il en est. Le serveur dit si je peux défier (canChallenge).
 */
export function Defi({ matchId, rechargement, rubrique }: Props) {
  const [etat, setEtat] = useState<Etat | null>(null)
  const [capitaine, setCapitaine] = useState<Equipe[]>([])
  const [noms, setNoms] = useState<{ equipe: string; adverse: string | null } | null>(null)
  const [choix, setChoix] = useState('')
  const [relire, setRelire] = useState(0)
  const [envoi, setEnvoi] = useState<Envoi>({ type: 'repos' })

  useEffect(() => {
    let actif = true
    const client = api()
    Promise.all([
      client.match.GET('/api/v1/matches/{id}/competition', { params: { path: { id: matchId } } }),
      client.team.GET('/api/v1/teams'),
      client.identity.GET('/api/v1/users/me'),
    ])
      .then(async ([competition, equipes, moi]) => {
        const e = competition.data ?? null
        const miennes = equipes.data ?? []
        const mesEquipes = miennes.filter((t) =>
          t.members?.some((m) => m.userId === moi.data?.id && m.role === 'CAPTAIN'),
        )
        const d = e?.challenge
        const n = d
          ? {
              equipe: await nomEquipe(d.teamId, miennes),
              adverse: d.opponentTeamId ? await nomEquipe(d.opponentTeamId, miennes) : null,
            }
          : null
        if (!actif) return
        setEtat(e)
        setCapitaine(mesEquipes)
        setChoix((c) => c || mesEquipes[0]?.id || '')
        setNoms(n)
      })
      .catch(() => {
        if (actif) setEtat(null)
      })
    return () => {
      actif = false
    }
  }, [matchId, rechargement, relire])

  if (!etat || (!etat.challenge && !etat.canChallenge)) return null

  async function defier() {
    if (choix === '' || envoi.type === 'envoi') return
    setEnvoi({ type: 'envoi' })
    try {
      const { error, response } = await api().match.POST('/api/v1/matches/{id}/challenge', {
        params: { path: { id: matchId } },
        body: { teamId: choix, visibility: 'PUBLIC' },
      })
      if (response.ok) {
        setEnvoi({ type: 'repos' })
        setRelire((n) => n + 1)
      } else setEnvoi({ type: 'erreur', message: messageServeur(response.status, error) })
    } catch {
      setEnvoi({ type: 'erreur', message: INDISPONIBLE })
    }
  }

  const d = etat.challenge
  return rubrique(
    'Défi entre équipes',
    <>
      {d?.status === 'POSTED' && noms ? (
        <Info>
          {d.visibility === 'PUBLIC'
            ? `Défi public de ${noms.equipe} : en attente d’une équipe adverse.`
            : `Défi de ${noms.equipe} envoyé à ${noms.adverse ?? 'une équipe'} : en attente de sa réponse.`}
        </Info>
      ) : null}
      {d?.status === 'ACCEPTED' && noms ? (
        <Text style={styles.fort}>
          Match entre équipes : {noms.equipe} contre {noms.adverse ?? 'une équipe'}. Le score sera
          saisi par les deux capitaines.
        </Text>
      ) : null}
      {etat.canChallenge ? (
        <View style={styles.formulaire}>
          <Texte>
            Transforme ce match en défi : les capitaines des autres équipes le verront dans leur
            onglet Équipes et pourront l’accepter avant le coup d’envoi.
          </Texte>
          {capitaine.length > 1
            ? capitaine.map((t) => (
                <Pressable
                  key={t.id}
                  accessibilityRole="radio"
                  accessibilityLabel={t.name}
                  accessibilityState={{ checked: choix === t.id }}
                  onPress={() => setChoix(t.id)}
                  style={styles.choix}
                >
                  <View style={[styles.rond, choix === t.id && styles.rondCoche]} />
                  <Text style={styles.fort}>{t.name}</Text>
                </Pressable>
              ))
            : null}
          <Bouton
            libelle={
              envoi.type === 'envoi'
                ? 'Envoi…'
                : capitaine.length === 1
                  ? `Lancer un défi public avec ${capitaine[0].name}`
                  : 'Lancer un défi public'
            }
            desactive={choix === '' || envoi.type === 'envoi'}
            onPress={defier}
          />
        </View>
      ) : null}
      {envoi.type === 'erreur' ? <Alerte>{envoi.message}</Alerte> : null}
    </>,
  )
}

const styles = StyleSheet.create({
  formulaire: { gap: 10 },
  fort: { color: couleurs.papier, fontFamily: polices.texteMoyen, fontSize: 16 },
  choix: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rond: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: couleurs.sauge },
  rondCoche: { backgroundColor: couleurs.citron, borderColor: couleurs.citron },
})
