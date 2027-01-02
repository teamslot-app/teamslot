import type { MessagingComponents } from '@teamslot/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { AppState } from 'react-native'

import { api } from '../api'

export type Message = MessagingComponents['schemas']['Message']

const PAUSE_MS = 5000
const PAR_PAGE = 50
const auPremierPlan = () => AppState.currentState !== 'background'

/** Ajoute sans doublon, dans l'ordre d'envoi. */
export function fusionner(anciens: Message[], nouveaux: Message[]): Message[] {
  const connus = new Set(anciens.map((m) => m.id))
  return [...anciens, ...nouveaux.filter((m) => !connus.has(m.id))].sort(
    (a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt),
  )
}

/**
 * Messages d'un match. Comme sur le web (matchs/useDiscussion.ts), HTTP est la source de vérité, avec un curseur ;
 * sur mobile il n'y a pas de connexion WebSocket : l'écran relit les nouveaux messages toutes les 5 secondes, et
 * seulement quand il est ouvert et l'application au premier plan.
 */
export function useDiscussion(matchId: string) {
  const [messages, setMessages] = useState<Message[]>([])
  const [anciens, setAnciens] = useState<string | null>(null)
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'refuse' | 'erreur'>('chargement')
  const [historique, setHistorique] = useState(false)
  const [erreurHistorique, setErreurHistorique] = useState(false)
  const relire = useRef<() => void>(() => {})

  useFocusEffect(
    useCallback(() => {
      let actif = true
      let enCours = false
      let charge = false
      let refuse = false
      let curseur: string | null = null
      let dernier: string | null = null
      let dernierLu: string | null = null

      async function marquerLu() {
        if (!dernier || dernier === dernierLu || !auPremierPlan()) return
        const id = dernier
        const { response } = await api().messaging.POST('/api/v1/matches/{matchId}/read', {
          params: { path: { matchId } },
          body: { upToMessageId: id },
        })
        if (response.ok) dernierLu = id
      }

      async function synchroniser() {
        if (!actif || enCours || refuse) return
        enCours = true
        try {
          for (let page = 0; page < 10 && actif; page++) {
            const depuis: string | null = curseur
            const { data, response } = await api().messaging.GET(
              '/api/v1/matches/{matchId}/messages',
              {
                params: {
                  path: { matchId },
                  query: { limit: PAR_PAGE, ...(depuis ? { after: depuis } : {}) },
                },
              },
            )
            if (!actif) return
            if (!data) {
              if (response.status === 403 || response.status === 404) {
                refuse = true
                setMessages([])
                setAnciens(null)
                setEtat('refuse')
              } else if (!charge) setEtat('erreur')
              return
            }
            if (!charge) setAnciens(data.olderCursor ?? null)
            charge = true
            setEtat('pret')
            setMessages((avant) => fusionner(avant, data.items))
            if (data.items.length > 0) dernier = data.items[data.items.length - 1].id
            curseur = data.newerCursor ?? curseur
            if (!depuis || data.items.length < PAR_PAGE || curseur === depuis) break
          }
          await marquerLu()
        } catch {
          if (actif && !charge) setEtat('erreur')
        } finally {
          enCours = false
        }
      }

      relire.current = () => void synchroniser()
      void synchroniser()
      const minuteur = setInterval(() => {
        if (auPremierPlan()) void synchroniser()
      }, PAUSE_MS)
      return () => {
        actif = false
        clearInterval(minuteur)
        relire.current = () => {}
      }
    }, [matchId]),
  )

  async function plusAnciens() {
    if (!anciens || historique) return
    setHistorique(true)
    setErreurHistorique(false)
    try {
      const { data } = await api().messaging.GET('/api/v1/matches/{matchId}/messages', {
        params: { path: { matchId }, query: { before: anciens, limit: PAR_PAGE } },
      })
      if (!data) {
        setErreurHistorique(true)
        return
      }
      setMessages((avant) => fusionner(avant, data.items))
      setAnciens(data.olderCursor ?? null)
    } catch {
      setErreurHistorique(true)
    } finally {
      setHistorique(false)
    }
  }

  return {
    messages,
    anciens,
    etat,
    historique,
    erreurHistorique,
    plusAnciens,
    actualiser: () => relire.current(),
    ajouter: (m: Message) => setMessages((avant) => fusionner(avant, [m])),
  }
}
