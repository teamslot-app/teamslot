import { Redirect, router } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { ErreurAuth, ErreurInscription, sInscrire } from '../src/auth/actions'
import { deposer } from '../src/auth/passage'
import { useEstConnecte } from '../src/auth/useSession'
import { dateIso, formaterSaisieDate } from '../src/dateNaissance'
import { motDePasseValide, reglesMotDePasse } from '../src/motDePasse'
import { composerNumero, numeroValide, PAYS_PAR_DEFAUT, type Pays } from '../src/pays'
import { couleurs, polices } from '../src/theme/jetons'
import { Alerte } from '../src/ui/Alerte'
import { Bouton } from '../src/ui/Bouton'
import { Champ } from '../src/ui/Champ'
import { ChampTelephone } from '../src/ui/ChampTelephone'
import { CriteresMotDePasse } from '../src/ui/CriteresMotDePasse'
import { EcranAuth } from '../src/ui/EcranAuth'
import { Lien } from '../src/ui/Lien'
import { Texte } from '../src/ui/Texte'

type Champs = 'displayName' | 'email' | 'telephone' | 'naissance' | 'password' | 'confirmation'
type Erreurs = Partial<Record<Champs, string>>
type Etape = 1 | 2 | 3

/** Les trois étapes du web : peu de champs à la fois, et on ne passe à la suivante que si celle-ci est correcte. */
const ETAPES: Record<Etape, { titre: string; champs: Champs[] }> = {
  1: { titre: 'Toi', champs: ['displayName', 'naissance'] },
  2: { titre: 'Pour te joindre', champs: ['email', 'telephone'] },
  3: { titre: 'Ton mot de passe', champs: ['password', 'confirmation'] },
}

/**
 * SCRUM-135 — inscription v2, comme la page Inscription du web : en trois étapes vérifiées une à une, « Retour »
 * garde ce qui a été saisi, et une erreur du serveur ramène à l'étape du champ concerné. Tout reste en mémoire ;
 * une seule requête est envoyée, à la fin.
 */
export default function Inscription() {
  const estConnecte = useEstConnecte()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [pays, setPays] = useState<Pays>(PAYS_PAR_DEFAUT)
  const [numero, setNumero] = useState('')
  const [naissance, setNaissance] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [etape, setEtape] = useState<Etape>(1)

  const telephone = composerNumero(pays, numero)
  const regles = useMemo(
    () => reglesMotDePasse(password, { nom: displayName, email, telephone }),
    [password, displayName, email, telephone],
  )

  if (estConnecte) return <Redirect href="/terrains" />

  function verifier(): Erreurs {
    const e: Erreurs = {}
    if (!displayName.trim()) e.displayName = 'Entre le nom que verront tes coéquipiers.'
    if (!dateIso(naissance)) e.naissance = 'Entre ta date de naissance.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      e.email = 'Entre une adresse e-mail valide, par exemple nom@gmail.com.'
    if (!numeroValide(pays, telephone)) e.telephone = `Ce numéro n'est pas valide pour ${pays.nom}.`
    if (!motDePasseValide(password, { nom: displayName, email, telephone }))
      e.password = 'Le mot de passe ne respecte pas encore toutes les règles.'
    if (confirmation !== password) e.confirmation = 'Les deux mots de passe ne sont pas identiques.'
    return e
  }

  /** Erreurs des seules étapes jusqu'à « jusqua » (les suivantes ne sont pas encore remplies). */
  function erreursJusqua(jusqua: Etape): Erreurs {
    const toutes = verifier()
    const gardees: Erreurs = {}
    for (let n = 1 as Etape; n <= jusqua; n = (n + 1) as Etape) {
      for (const champ of ETAPES[n].champs) if (toutes[champ]) gardees[champ] = toutes[champ]
    }
    return gardees
  }

  function premiereEtapeEnErreur(e: Erreurs): Etape | null {
    for (const n of [1, 2, 3] as Etape[]) if (ETAPES[n].champs.some((c) => e[c])) return n
    return null
  }

  function retour() {
    setErreur(null)
    setErreurs({})
    setEtape((n) => Math.max(1, n - 1) as Etape)
  }

  async function soumettre() {
    if (enCours) return
    setErreur(null)
    const trouvees = erreursJusqua(etape)
    setErreurs(trouvees)
    const enErreur = premiereEtapeEnErreur(trouvees)
    if (enErreur) {
      if (enErreur !== etape) setEtape(enErreur)
      return
    }
    if (etape < 3) {
      setEtape((etape + 1) as Etape)
      return
    }
    setEnCours(true)
    try {
      await sInscrire({
        displayName: displayName.trim(),
        email: email.trim(),
        phone: telephone,
        phoneCountry: pays.code,
        birthDate: dateIso(naissance)!,
        password,
      })
      // SCRUM-135 : le compte est créé, l'e-mail doit être vérifié avant la première connexion
      deposer({ email: email.trim() })
      router.replace('/verification')
    } catch (err) {
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
      if (err instanceof ErreurInscription && err.etape) setEtape(err.etape)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <EcranAuth
      titre="Créer un compte"
      sousTitre="Ton équipe t'attend. Une minute suffit."
      bas={
        <>
          <Texte>Déjà un compte ?</Texte>
          <Lien libelle="Se connecter" onPress={() => router.replace('/connexion')} />
          <Lien
            libelle="Mot de passe oublié ?"
            onPress={() => router.push('/mot-de-passe-oublie')}
          />
        </>
      }
    >
      <View style={styles.barres} accessible accessibilityLabel={`Étape ${etape} sur 3`}>
        {([1, 2, 3] as Etape[]).map((n) => (
          <View key={n} style={[styles.barre, n <= etape && styles.barreFaite]} />
        ))}
      </View>
      <View accessible accessibilityRole="header">
        <Text style={styles.surtitre}>Étape {etape} sur 3</Text>
        <Text style={styles.titreEtape}>{ETAPES[etape].titre}</Text>
      </View>
      {etape === 1 && (
        <>
          <Champ
            libelle="Nom affiché"
            autoComplete="nickname"
            maxLength={40}
            aide="C'est le nom que verront tes coéquipiers."
            erreur={erreurs.displayName}
            value={displayName}
            onChangeText={setDisplayName}
          />
          <Champ
            libelle="Date de naissance"
            keyboardType="number-pad"
            autoComplete="birthdate-full"
            placeholder="JJ/MM/AAAA"
            maxLength={10}
            erreur={erreurs.naissance}
            value={naissance}
            onChangeText={(texte) => setNaissance(formaterSaisieDate(texte))}
          />
        </>
      )}
      {etape === 2 && (
        <>
          <Champ
            libelle="Adresse e-mail"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            placeholder="nom@gmail.com"
            aide="On t'enverra un code à 6 chiffres pour la vérifier."
            erreur={erreurs.email}
            value={email}
            onChangeText={setEmail}
          />
          <ChampTelephone
            pays={pays}
            onPays={setPays}
            numero={numero}
            onNumero={setNumero}
            erreur={erreurs.telephone}
          />
        </>
      )}
      {etape === 3 && (
        <>
          <Champ
            libelle="Mot de passe"
            motDePasse
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={128}
            aide={<CriteresMotDePasse regles={regles} />}
            erreur={erreurs.password}
            value={password}
            onChangeText={setPassword}
          />
          <Champ
            libelle="Confirme le mot de passe"
            motDePasse
            autoComplete="new-password"
            textContentType="newPassword"
            erreur={erreurs.confirmation}
            value={confirmation}
            onChangeText={setConfirmation}
          />
        </>
      )}
      {erreur ? <Alerte>{erreur}</Alerte> : null}
      <Bouton
        libelle={etape < 3 ? 'Continuer' : enCours ? 'Création…' : 'Créer mon compte'}
        desactive={enCours}
        onPress={soumettre}
      />
      {etape > 1 && <Lien libelle="Retour" onPress={retour} />}
    </EcranAuth>
  )
}

const styles = StyleSheet.create({
  barres: { flexDirection: 'row', gap: 8 },
  barre: { flex: 1, height: 6, backgroundColor: couleurs.nuitClaire },
  barreFaite: { backgroundColor: couleurs.citron },
  surtitre: {
    color: couleurs.citron,
    fontFamily: polices.texteGras,
    fontSize: 12,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
  },
  titreEtape: { marginTop: 4, color: couleurs.papier, fontFamily: polices.titreGras, fontSize: 20 },
})
