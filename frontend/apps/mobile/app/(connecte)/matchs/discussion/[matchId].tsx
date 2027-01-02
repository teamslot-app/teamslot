import { randomUUID } from 'expo-crypto'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../../../src/api'
import { formatHeure } from '../../../../src/format'
import { titreDuMatch } from '../../../../src/messages/titre'
import { useDiscussion } from '../../../../src/messages/useDiscussion'
import { couleurs, hauteurs, polices } from '../../../../src/theme/jetons'
import { Alerte } from '../../../../src/ui/Alerte'
import { Bouton } from '../../../../src/ui/Bouton'
import { Chargement } from '../../../../src/ui/Chargement'
import { Lien } from '../../../../src/ui/Lien'
import { Texte, Titre } from '../../../../src/ui/Texte'

const LONGUEUR_MAX = 2000

/**
 * Discussion d'un match, reprise du web (SCRUM-51). Réservée aux comptes qui participent au match : le serveur
 * répond 403 aux autres. Les messages sont du texte brut. Un envoi raté garde son identifiant : le renvoyer ne crée
 * pas de doublon.
 */
export default function Discussion() {
  const { matchId = '' } = useLocalSearchParams<{ matchId: string }>()
  const chat = useDiscussion(matchId)
  const [titre, setTitre] = useState('Discussion du match')
  // undefined : pas encore lu ; null : lecture impossible
  const [moi, setMoi] = useState<string | null | undefined>(undefined)
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const tentative = useRef<{ id: string; contenu: string } | null>(null)

  useEffect(() => {
    let actif = true
    titreDuMatch(matchId).then((t) => {
      if (actif) setTitre(t)
    })
    api()
      .identity.GET('/api/v1/users/me')
      .then(({ data }) => {
        if (actif) setMoi(data?.id ?? null)
      })
      .catch(() => {
        if (actif) setMoi(null)
      })
    return () => {
      actif = false
    }
  }, [matchId])

  async function envoyer() {
    const contenu = texte.trim()
    if (envoi || contenu === '') return
    if (tentative.current?.contenu !== contenu) tentative.current = { id: randomUUID(), contenu }
    setEnvoi(true)
    setErreur('')
    try {
      const { data, response } = await api().messaging.POST('/api/v1/matches/{matchId}/messages', {
        params: { path: { matchId } },
        body: { clientMessageId: tentative.current.id, content: contenu },
      })
      if (!data) {
        setErreur(
          response.status === 429
            ? 'Trop de messages, attends quelques secondes avant de renvoyer.'
            : response.status === 403
              ? 'Le chat est réservé aux participants.'
              : 'Envoi impossible. Tu peux réessayer sans créer de doublon.',
        )
        return
      }
      chat.ajouter(data)
      tentative.current = null
      setTexte('')
    } catch {
      setErreur('Connexion interrompue. Réessaie pour renvoyer le même message.')
    } finally {
      setEnvoi(false)
    }
  }

  // Le contrat ne donne pas le surnom des autres joueurs : « Joueur 1 », « Joueur 2 », comme sur le web.
  const autres = [...new Set(chat.messages.map((m) => m.senderId).filter((id) => id !== moi))]
  const auteur = (id: string) => (id === moi ? 'Toi' : `Joueur ${autres.indexOf(id) + 1}`)
  const pret = chat.etat === 'pret' && moi != null

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.page}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.entete}>
          <Lien libelle="← Discussions" onPress={() => router.navigate('/matchs/discussions')} />
          <Titre>{titre}</Titre>
          <Lien libelle="Voir le match" onPress={() => router.push(`/matchs/${matchId}`)} />
          {chat.etat === 'refuse' ? (
            <Alerte>Cette discussion n’est pas disponible pour ton compte.</Alerte>
          ) : null}
          {chat.etat === 'erreur' ? (
            <>
              <Alerte>Impossible de charger les messages.</Alerte>
              <Lien libelle="Réessayer" onPress={chat.actualiser} />
            </>
          ) : null}
          {moi === null ? <Alerte>Impossible de charger ton compte.</Alerte> : null}
          {chat.etat === 'chargement' || (chat.etat === 'pret' && moi === undefined) ? (
            <Chargement texte="Chargement des messages…" />
          ) : null}
        </View>

        {pret ? (
          <>
            <FlatList
              inverted={chat.messages.length > 0}
              style={styles.page}
              data={[...chat.messages].reverse()}
              keyExtractor={(m) => m.id}
              contentContainerStyle={styles.fil}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Texte style={styles.vide}>
                  Aucun message pour l’instant. Lance la discussion !
                </Texte>
              }
              // Liste inversée : le pied s'affiche en haut, au-dessus du plus ancien message.
              ListFooterComponent={
                <>
                  {chat.erreurHistorique ? (
                    <Alerte>Impossible de charger les messages précédents.</Alerte>
                  ) : null}
                  {chat.anciens ? (
                    <Lien
                      libelle="Messages précédents"
                      desactive={chat.historique}
                      onPress={() => void chat.plusAnciens()}
                    />
                  ) : null}
                </>
              }
              renderItem={({ item: m }) => {
                const mien = m.senderId === moi
                return (
                  <View style={[styles.message, mien ? styles.mien : styles.autre]}>
                    <Text style={[styles.auteur, mien && styles.surCitron]}>
                      {auteur(m.senderId)} · {formatHeure(m.sentAt)}
                    </Text>
                    <Text selectable style={[styles.contenu, mien && styles.surCitron]}>
                      {m.content}
                    </Text>
                  </View>
                )
              }}
            />
            <View style={styles.saisie}>
              {erreur ? <Alerte>{erreur}</Alerte> : null}
              <TextInput
                accessibilityLabel="Ton message"
                placeholder="Ton message"
                placeholderTextColor={couleurs.sauge}
                multiline
                maxLength={LONGUEUR_MAX}
                editable={!envoi}
                value={texte}
                onChangeText={setTexte}
                style={styles.champ}
              />
              <Bouton
                libelle={envoi ? 'Envoi…' : 'Envoyer'}
                desactive={envoi || texte.trim() === ''}
                onPress={() => void envoyer()}
              />
            </View>
          </>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  entete: { paddingHorizontal: 24, paddingTop: 16, gap: 8 },
  fil: { paddingHorizontal: 24, paddingVertical: 16, gap: 12, flexGrow: 1 },
  vide: { textAlign: 'center', marginTop: 32 },
  message: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  mien: { alignSelf: 'flex-end', backgroundColor: couleurs.citron },
  autre: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: couleurs.ligne,
    backgroundColor: couleurs.surface,
  },
  auteur: { color: couleurs.sauge, fontFamily: polices.texteGras, fontSize: 12 },
  contenu: { color: couleurs.papier, fontFamily: polices.texte, fontSize: 16, lineHeight: 22 },
  surCitron: { color: couleurs.encre },
  saisie: {
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: couleurs.ligne,
  },
  champ: {
    minHeight: hauteurs.champ,
    maxHeight: 120,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: couleurs.ligne,
    backgroundColor: couleurs.nuitClaire,
    color: couleurs.papier,
    fontFamily: polices.texte,
    fontSize: 16,
  },
})
