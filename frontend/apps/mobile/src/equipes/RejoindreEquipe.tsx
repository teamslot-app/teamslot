import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { api } from '../api'
import { couleurs, polices } from '../theme/jetons'
import { Alerte } from '../ui/Alerte'
import { Bouton } from '../ui/Bouton'
import { Champ } from '../ui/Champ'
import { Info } from '../ui/Info'
import { Texte } from '../ui/Texte'
import { lireCodeEquipe, messageDemande } from './code'
import type { Equipe } from './donnees'

/**
 * Demander à rejoindre une équipe avec le code ou le lien de son capitaine, comme le web
 * (pages/RejoindreEquipe.tsx, SCRUM-80). L'équipe est montrée avant l'envoi ; le capitaine décide.
 */
export function RejoindreEquipe({ mesEquipes }: { mesEquipes: string[] }) {
  const [saisie, setSaisie] = useState('')
  const [equipe, setEquipe] = useState<Equipe | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const [envoyee, setEnvoyee] = useState(false)

  async function chercher() {
    const code = lireCodeEquipe(saisie)
    setEquipe(null)
    setEnvoyee(false)
    setErreur('')
    if (!code) {
      setErreur('Ce code n’est pas valable. Colle le code ou le lien donné par le capitaine.')
      return
    }
    setOccupe(true)
    try {
      const { data, response } = await api().team.GET('/api/v1/teams/{id}', {
        params: { path: { id: code } },
      })
      if (data) setEquipe(data)
      else setErreur(messageDemande(response.status))
    } catch {
      setErreur('Connexion impossible. Réessaie.')
    } finally {
      setOccupe(false)
    }
  }

  async function demander(id: string) {
    setOccupe(true)
    setErreur('')
    try {
      // Aucun corps : le serveur lit l'identité du joueur dans le jeton.
      const { response } = await api().team.POST('/api/v1/teams/{id}/join-requests', {
        params: { path: { id } },
      })
      if (response.ok) setEnvoyee(true)
      else setErreur(messageDemande(response.status))
    } catch {
      setErreur('Connexion impossible. Réessaie.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <>
      <Champ
        libelle="Code ou lien de l’équipe"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={200}
        value={saisie}
        onChangeText={(t) => {
          setSaisie(t)
          setErreur('')
        }}
        aide="Demande-le au capitaine : il est affiché sur la fiche de son équipe."
      />
      <Bouton
        libelle="Trouver l’équipe"
        variante="contour"
        desactive={occupe || saisie.trim() === ''}
        onPress={chercher}
      />
      {erreur ? <Alerte>{erreur}</Alerte> : null}
      {equipe ? (
        <View style={styles.equipe}>
          <Text style={styles.nom}>{equipe.name}</Text>
          <Texte>
            {[equipe.city, `${equipe.members?.length ?? 0} membre(s)`].filter(Boolean).join(' · ')}
          </Texte>
          {equipe.bio ? <Texte>{equipe.bio}</Texte> : null}
          {mesEquipes.includes(equipe.id) ? (
            <Info>Tu fais déjà partie de cette équipe.</Info>
          ) : envoyee ? (
            <Info>Demande envoyée : le capitaine doit l’accepter.</Info>
          ) : (
            <Bouton
              libelle="Demander à rejoindre"
              desactive={occupe}
              onPress={() => void demander(equipe.id)}
            />
          )}
        </View>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  equipe: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: couleurs.ligne },
  nom: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 24 },
})
