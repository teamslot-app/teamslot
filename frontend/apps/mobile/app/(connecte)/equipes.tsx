import { useFocusEffect } from 'expo-router'
import { useCallback, useState, type ReactNode } from 'react'
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../src/api'
import {
  chargerEquipes,
  messageEquipe,
  ROLES,
  type Donnees,
  type Equipe,
  type Joueur,
} from '../../src/equipes/donnees'
import { BilanEquipe } from '../../src/equipes/BilanEquipe'
import { DefisARelever } from '../../src/equipes/DefisARelever'
import { RejoindreEquipe } from '../../src/equipes/RejoindreEquipe'
import { couleurs, polices } from '../../src/theme/jetons'
import { Alerte } from '../../src/ui/Alerte'
import { Bouton } from '../../src/ui/Bouton'
import { Champ } from '../../src/ui/Champ'
import { EnTetePage } from '../../src/ui/EnTetePage'
import { Info } from '../../src/ui/Info'
import { Lien } from '../../src/ui/Lien'
import { Texte } from '../../src/ui/Texte'

type Agir = (operation: () => Promise<Response>, confirmation: string) => Promise<boolean>

/**
 * Mes équipes, reprises du web (pages/Equipes.tsx, SCRUM-80) : créer une équipe (j'en deviens capitaine), traiter
 * mes invitations, inviter un joueur par son surnom (capitaine et vice-capitaine), quitter une équipe. Le serveur
 * (team-service) décide de chaque droit ; relu à chaque retour sur l'onglet.
 */
export default function Equipes() {
  const [donnees, setDonnees] = useState<Donnees | null | undefined>(undefined)
  const [nom, setNom] = useState('')
  const [ville, setVille] = useState('')
  const [bio, setBio] = useState('')
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  // Compte les actions réussies : les défis à relever sont relus après chacune.
  const [actions, setActions] = useState(0)

  useFocusEffect(
    useCallback(() => {
      let actif = true
      chargerEquipes().then((d) => {
        if (actif) setDonnees(d)
      })
      return () => {
        actif = false
      }
    }, []),
  )

  const recharger = () => chargerEquipes().then(setDonnees)

  const agir: Agir = async (operation, confirmation) => {
    setOccupe(true)
    setErreur('')
    setMessage('')
    try {
      const reponse = await operation()
      if (!reponse.ok) {
        setErreur(messageEquipe(reponse.status))
        return false
      }
      setMessage(confirmation)
      setActions((n) => n + 1)
      void recharger()
      return true
    } catch {
      setErreur('Connexion impossible. Réessaie.')
      return false
    } finally {
      setOccupe(false)
    }
  }

  async function creer() {
    if (nom.trim().length < 2 || occupe) return
    const body = { name: nom.trim(), city: ville.trim() || undefined, bio: bio.trim() || undefined }
    const ok = await agir(
      async () => (await api().team.POST('/api/v1/teams', { body })).response,
      'Équipe créée. Tu en es le capitaine.',
    )
    if (ok) {
      setNom('')
      setVille('')
      setBio('')
    }
  }

  function repondre(id: string, accepter: boolean) {
    const chemin = accepter
      ? ('/api/v1/invitations/{id}/accept' as const)
      : ('/api/v1/invitations/{id}/decline' as const)
    void agir(
      async () => (await api().team.POST(chemin, { params: { path: { id } } })).response,
      accepter ? 'Invitation acceptée.' : 'Invitation refusée.',
    )
  }

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        <EnTetePage
          surtitre="Ton collectif"
          titre="Mes équipes"
          accroche="Construis ton équipe, retrouve tes coéquipiers et prépare vos prochains matchs."
        />
        {message ? <Info>{message}</Info> : null}
        {erreur ? <Alerte>{erreur}</Alerte> : null}

        {donnees === undefined ? <Texte style={styles.bloc}>Chargement des équipes…</Texte> : null}
        {donnees === null ? (
          <View style={styles.bloc}>
            <Alerte>Impossible de charger les équipes.</Alerte>
            <Lien
              libelle="Réessayer"
              onPress={() => {
                setDonnees(undefined)
                void recharger()
              }}
            />
          </View>
        ) : null}

        {donnees ? (
          <>
            <DefisARelever
              equipes={donnees.equipes}
              moi={donnees.moi}
              occupe={occupe}
              agir={agir}
              essai={actions}
            />

            {donnees.invitations.length > 0 ? (
              <Rubrique titre="Invitations à traiter">
                {donnees.invitations.map((i) => (
                  <View key={i.id} style={styles.carte}>
                    <Text style={styles.nomCarte}>{donnees.noms[i.teamId] ?? 'Équipe'}</Text>
                    <Texte>
                      {i.type === 'INVITATION'
                        ? 'Tu as été invité à rejoindre cette équipe.'
                        : 'Un joueur demande à rejoindre ton équipe.'}
                    </Texte>
                    <Bouton
                      libelle="Accepter"
                      desactive={occupe}
                      onPress={() => repondre(i.id, true)}
                    />
                    <Bouton
                      libelle="Refuser"
                      variante="contour"
                      desactive={occupe}
                      onPress={() => repondre(i.id, false)}
                    />
                  </View>
                ))}
              </Rubrique>
            ) : null}

            <Rubrique titre="Tes collectifs">
              {donnees.equipes.length === 0 ? (
                <Texte>
                  Tu ne fais encore partie d’aucune équipe. Crée la première, ou rejoins-en une avec
                  le code de son capitaine.
                </Texte>
              ) : null}
              {donnees.equipes.map((e) => (
                <CarteEquipe key={e.id} equipe={e} moi={donnees.moi} occupe={occupe} agir={agir} />
              ))}
            </Rubrique>

            <Rubrique titre="Rejoindre une équipe">
              <RejoindreEquipe mesEquipes={donnees.equipes.map((e) => e.id)} />
            </Rubrique>

            <Rubrique titre="Créer une équipe">
              <Champ libelle="Nom de l’équipe" maxLength={60} value={nom} onChangeText={setNom} />
              <Champ
                libelle="Ville (facultatif)"
                maxLength={60}
                value={ville}
                onChangeText={setVille}
              />
              <Champ
                libelle="Description (facultatif)"
                maxLength={280}
                value={bio}
                onChangeText={setBio}
              />
              <Bouton
                libelle="Créer mon équipe"
                desactive={occupe || nom.trim().length < 2}
                onPress={creer}
              />
            </Rubrique>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

function CarteEquipe({
  equipe,
  moi,
  occupe,
  agir,
}: {
  equipe: Equipe
  moi: string
  occupe: boolean
  agir: Agir
}) {
  const role = equipe.members?.find((m) => m.userId === moi)?.role
  const peutInviter = role === 'CAPTAIN' || role === 'VICE_CAPTAIN'
  const [recherche, setRecherche] = useState('')
  const [joueurs, setJoueurs] = useState<Joueur[]>([])
  // Membres trouvés par la recherche : le capitaine peut leur passer le brassard.
  const [membres, setMembres] = useState<Joueur[]>([])
  const [futur, setFutur] = useState<Joueur | null>(null)
  const [etatRecherche, setEtatRecherche] = useState('')
  const [cherche, setCherche] = useState(false)
  const [confirme, setConfirme] = useState(false)

  async function chercher() {
    if (recherche.trim().length < 3 || cherche) return
    setCherche(true)
    setEtatRecherche('')
    setJoueurs([])
    setMembres([])
    setFutur(null)
    try {
      const { data } = await api().identity.GET('/api/v1/users', {
        params: { query: { displayName: recherche.trim() } },
      })
      if (!data) {
        setEtatRecherche('Recherche impossible.')
        return
      }
      const resultats = data.filter((j) => !equipe.members?.some((m) => m.userId === j.id))
      const coequipiers =
        role === 'CAPTAIN'
          ? data.filter((j) => j.id !== moi && equipe.members?.some((m) => m.userId === j.id))
          : []
      setJoueurs(resultats)
      setMembres(coequipiers)
      if (resultats.length === 0 && coequipiers.length === 0)
        setEtatRecherche('Aucun joueur disponible.')
    } catch {
      setEtatRecherche('Recherche impossible.')
    } finally {
      setCherche(false)
    }
  }

  async function inviter(j: Joueur) {
    const ok = await agir(
      async () =>
        (
          await api().team.POST('/api/v1/teams/{id}/invitations', {
            params: { path: { id: equipe.id } },
            body: { userId: j.id },
          })
        ).response,
      'Invitation envoyée.',
    )
    if (ok) setJoueurs((js) => js.filter((x) => x.id !== j.id))
  }

  async function passerBrassard(j: Joueur) {
    const ok = await agir(
      async () =>
        (
          await api().team.POST('/api/v1/teams/{id}/captain', {
            params: { path: { id: equipe.id } },
            body: { userId: j.id },
          })
        ).response,
      `${j.displayName} est le nouveau capitaine.`,
    )
    if (ok) {
      setMembres([])
      setFutur(null)
    }
  }

  return (
    <View style={styles.carte}>
      <Text style={styles.nomEquipe}>{equipe.name}</Text>
      {role ? <Text style={styles.role}>{ROLES[role]}</Text> : null}
      {equipe.city ? <Texte>{equipe.city}</Texte> : null}
      {equipe.bio ? <Texte>{equipe.bio}</Texte> : null}
      <Texte>{equipe.members?.length ?? 0} membre(s)</Texte>
      {equipe.id ? <BilanEquipe teamId={equipe.id} /> : null}

      {peutInviter ? (
        <View style={styles.inviter}>
          <Text style={styles.nomCarte}>Inviter un joueur</Text>
          <Champ
            libelle="Surnom du joueur"
            maxLength={40}
            value={recherche}
            onChangeText={(t) => {
              setRecherche(t)
              setJoueurs([])
              setMembres([])
              setFutur(null)
            }}
          />
          <Lien
            libelle={cherche ? 'Recherche…' : 'Rechercher'}
            desactive={cherche || recherche.trim().length < 3}
            onPress={chercher}
          />
          {etatRecherche ? <Texte>{etatRecherche}</Texte> : null}
          {joueurs.map((j) => (
            <Lien
              key={j.id}
              libelle={`Inviter ${j.displayName}`}
              desactive={occupe}
              onPress={() => void inviter(j)}
            />
          ))}
          {membres.map((j) => (
            <Lien
              key={j.id}
              libelle={`Nommer ${j.displayName} capitaine`}
              desactive={occupe}
              onPress={() => setFutur(j)}
            />
          ))}
          {futur ? (
            <>
              <Texte>Passer le brassard à {futur.displayName} ? Tu ne seras plus capitaine.</Texte>
              <Bouton
                libelle="Confirmer le nouveau capitaine"
                variante="contour"
                desactive={occupe}
                onPress={() => void passerBrassard(futur)}
              />
              <Lien libelle="Garder le brassard" onPress={() => setFutur(null)} />
            </>
          ) : null}
          {role === 'CAPTAIN' && (equipe.members?.length ?? 0) > 1 ? (
            <Texte>Pour passer le brassard, recherche un membre de l’équipe.</Texte>
          ) : null}

          <Text style={styles.nomCarte}>Code de l’équipe</Text>
          <Text selectable style={styles.code}>
            {equipe.id}
          </Text>
          <Texte>
            Un joueur qui a ce code peut demander à rejoindre l’équipe. Tu acceptes ou refuses
            chaque demande.
          </Texte>
          <Lien
            libelle="Partager le code"
            onPress={() =>
              void Share.share({
                message: `Rejoins ${equipe.name} sur TeamSlot, onglet Équipes, avec ce code : ${equipe.id}`,
              }).catch(() => undefined)
            }
          />
        </View>
      ) : null}

      {confirme ? (
        <View style={styles.inviter}>
          <Texte>Quitter cette équipe ?</Texte>
          <Bouton
            libelle="Confirmer le départ"
            variante="contour"
            desactive={occupe}
            onPress={() =>
              void agir(
                async () =>
                  (
                    await api().team.POST('/api/v1/teams/{id}/leave', {
                      params: { path: { id: equipe.id } },
                    })
                  ).response,
                'Équipe quittée.',
              )
            }
          />
          <Lien libelle="Annuler" onPress={() => setConfirme(false)} />
        </View>
      ) : (
        <Lien libelle="Quitter l’équipe" desactive={occupe} onPress={() => setConfirme(true)} />
      )}
    </View>
  )
}

function Rubrique({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={styles.bloc}>
      <Text accessibilityRole="header" style={styles.titreRubrique}>
        {titre}
      </Text>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { padding: 24, paddingBottom: 48, gap: 12 },
  bloc: { marginTop: 28, gap: 12 },
  titreRubrique: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
  carte: {
    gap: 10,
    padding: 18,
    borderWidth: 1,
    borderColor: couleurs.nuitClaire,
    backgroundColor: couleurs.nuitClaire,
  },
  nomEquipe: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 26 },
  nomCarte: { color: couleurs.papier, fontFamily: polices.texteGras, fontSize: 16 },
  role: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  code: { color: couleurs.papier, fontFamily: polices.texteMoyen, fontSize: 14 },
  inviter: {
    gap: 10,
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: couleurs.nuit,
  },
})
