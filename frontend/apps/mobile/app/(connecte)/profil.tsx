import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { api } from '../../src/api'
import { session } from '../../src/auth/session'
import { masquerTelephone } from '../../src/telephone'
import { ChangerMotDePasse } from '../../src/profil/ChangerMotDePasse'
import { MesStatistiques } from '../../src/profil/MesStatistiques'
import { PhotoProfil } from '../../src/profil/PhotoProfil'
import { couleurs, polices } from '../../src/theme/jetons'
import { Alerte } from '../../src/ui/Alerte'
import { Bouton } from '../../src/ui/Bouton'
import { Champ } from '../../src/ui/Champ'
import { Chargement } from '../../src/ui/Chargement'
import { EnTetePage } from '../../src/ui/EnTetePage'
import { Info } from '../../src/ui/Info'
import { Lien } from '../../src/ui/Lien'
import { Texte } from '../../src/ui/Texte'

const lireProfil = () => api().identity.GET('/api/v1/users/me')
type ProfilUtilisateur = NonNullable<Awaited<ReturnType<typeof lireProfil>>['data']>

const SURNOM_MAX = 40

/**
 * Mon profil, repris du web (pages/Profil.tsx, SCRUM-95) : une « carte de joueur » qui montre ce que voient les autres
 * (le surnom seulement), le surnom à modifier, le numéro masqué par défaut, et la déconnexion. Aucun identifiant
 * envoyé : le serveur lit le compte dans le jeton et revérifie tout (1 à 40 caractères, tout autre champ refusé).
 */
export default function Profil() {
  // undefined : chargement ; null : erreur
  const [profil, setProfil] = useState<ProfilUtilisateur | null | undefined>(undefined)
  const [surnom, setSurnom] = useState('')
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'enregistre' | 'erreur' | 'pris'>('repos')
  const [numeroVisible, setNumeroVisible] = useState(false)

  useEffect(() => {
    let actif = true
    lireProfil()
      .then(({ data }) => {
        if (!actif) return
        setProfil(data ?? null)
        setSurnom(data?.displayName ?? '')
      })
      .catch(() => {
        if (actif) setProfil(null)
      })
    return () => {
      actif = false
    }
  }, [])

  const propre = surnom.trim()
  const valide = propre.length >= 1 && propre.length <= SURNOM_MAX

  async function enregistrer() {
    if (!valide || etat === 'envoi') return
    setEtat('envoi')
    try {
      // Seul displayName est envoyé : jamais le profil entier (le serveur refuserait tout autre champ)
      const { data, response } = await api().identity.PATCH('/api/v1/users/me', {
        body: { displayName: propre },
      })
      if (!data) {
        setEtat(response.status === 409 ? 'pris' : 'erreur')
        return
      }
      setProfil(data)
      setSurnom(data.displayName ?? propre)
      setEtat('enregistre')
    } catch {
      setEtat('erreur')
    }
  }

  if (profil === undefined) return <Chargement texte="Chargement du profil…" />

  return (
    <SafeAreaView style={styles.page} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        <EnTetePage
          surtitre="Ton compte"
          titre="Mon profil"
          accroche="Les autres joueurs voient ta photo, ton surnom et tes statistiques de jeu. Ton numéro reste entre toi et TeamSlot."
        />

        {profil === null ? (
          <View style={styles.bloc}>
            <Alerte>Impossible de charger ton profil. Réessaie dans un instant.</Alerte>
          </View>
        ) : (
          <>
            <View style={styles.carte}>
              <Text style={styles.etiquette}>Ta carte de joueur</Text>
              <PhotoProfil id={profil.id} nom={profil.displayName ?? propre} />
              <Text style={styles.surnom}>{profil.displayName ?? 'Sans surnom'}</Text>
              <Texte style={styles.petit}>
                Les autres voient ta photo, ton surnom et tes statistiques de jeu, jamais ton
                numéro.
              </Texte>
            </View>

            <View style={styles.bloc}>
              <Champ
                libelle="Surnom"
                autoComplete="nickname"
                maxLength={SURNOM_MAX}
                value={surnom}
                aide="C’est le nom que voient les autres joueurs (1 à 40 caractères)."
                erreur={surnom !== '' && !valide ? '1 à 40 caractères.' : null}
                onChangeText={(texte) => {
                  setSurnom(texte)
                  setEtat('repos')
                }}
              />
              <Bouton
                libelle={etat === 'envoi' ? 'Enregistrement…' : 'Enregistrer'}
                desactive={!valide || etat === 'envoi'}
                onPress={enregistrer}
              />
              {etat === 'enregistre' ? <Info>Surnom enregistré.</Info> : null}
              {etat === 'pris' ? <Alerte>Ce surnom est déjà pris. Choisis-en un autre.</Alerte> : null}
              {etat === 'erreur' ? (
                <Alerte>
                  Surnom non enregistré : 1 à 40 caractères, ou serveur injoignable. Réessaie.
                </Alerte>
              ) : null}
            </View>

            <MesStatistiques />

            <ChangerMotDePasse
              contexte={{
                nom: profil.displayName ?? '',
                email: profil.email ?? '',
                telephone: profil.phone,
              }}
            />

            <View style={[styles.bloc, styles.separe]}>
              <Text accessibilityRole="header" style={styles.titreRubrique}>
                Téléphone
              </Text>
              <Text style={styles.numero}>
                {numeroVisible ? profil.phone : masquerTelephone(profil.phone)}
              </Text>
              <Lien
                libelle={numeroVisible ? 'Masquer le numéro' : 'Afficher le numéro'}
                onPress={() => setNumeroVisible((v) => !v)}
              />
              <Texte style={styles.petit}>
                Ton numéro reste privé : il n’est jamais montré aux autres joueurs, ni dans la
                recherche. Il est masqué ici aussi, au cas où tu partages ton écran.
              </Texte>
            </View>
          </>
        )}

        <View style={[styles.bloc, styles.separe]}>
          <Bouton libelle="Se déconnecter" variante="contour" onPress={() => session.fermer()} />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.nuit },
  contenu: { padding: 24, paddingBottom: 48 },
  bloc: { marginTop: 32, gap: 14 },
  separe: { paddingTop: 24, borderTopWidth: 1, borderTopColor: couleurs.nuitClaire },
  carte: {
    marginTop: 32,
    padding: 20,
    gap: 14,
    borderWidth: 1,
    borderColor: couleurs.ligne,
    borderRadius: 13,
    backgroundColor: couleurs.surface,
  },
  etiquette: {
    color: couleurs.sauge,
    fontFamily: polices.texteGras,
    fontSize: 12,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
  },
  surnom: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 28 },
  petit: { fontSize: 14, lineHeight: 20 },
  titreRubrique: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 13,
    letterSpacing: 2.6,
    textTransform: 'uppercase',
  },
  numero: { color: couleurs.papier, fontFamily: polices.titre, fontSize: 24 },
})
