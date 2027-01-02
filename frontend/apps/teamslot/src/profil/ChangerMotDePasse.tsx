import { useState, type FormEvent } from 'react'
import { changerMotDePasse, ErreurAuth } from '@teamslot/ui/auth/actions'
import { motDePasseValide, reglesMotDePasse, type Contexte } from '@teamslot/ui/motDePasse'
import Alerte from '@teamslot/ui/ui/Alerte'
import Champ from '@teamslot/ui/ui/Champ'
import CriteresMotDePasse from '@teamslot/ui/ui/CriteresMotDePasse'
import Info from '@teamslot/ui/ui/Info'

/** Changer mon mot de passe : l'actuel est exigé, et les autres appareils sont déconnectés par le serveur. */
export default function ChangerMotDePasse({ contexte }: { contexte: Contexte }) {
  const [ouvert, setOuvert] = useState(false)
  const [actuel, setActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [reussi, setReussi] = useState(false)
  const [enCours, setEnCours] = useState(false)

  function fermer() {
    setOuvert(false)
    setActuel('')
    setNouveau('')
    setConfirmation('')
    setErreur(null)
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault()
    if (enCours) return
    setErreur(null)
    if (actuel === '') return setErreur('Entre ton mot de passe actuel.')
    if (!motDePasseValide(nouveau, contexte)) return setErreur('Le nouveau mot de passe ne respecte pas encore toutes les règles.')
    if (nouveau !== confirmation) return setErreur('Les deux nouveaux mots de passe sont différents.')
    setEnCours(true)
    try {
      await changerMotDePasse(actuel, nouveau)
      fermer()
      setReussi(true)
    } catch (err) {
      setErreur(err instanceof ErreurAuth ? err.message : 'Une erreur est survenue.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <section aria-labelledby="titre-mot-de-passe" className="flex flex-col gap-4 border-t border-sauge/15 pt-8">
      <h2 id="titre-mot-de-passe" className="text-sm font-semibold tracking-[0.2em] text-citron uppercase">
        Mot de passe
      </h2>
      {reussi && <Info>Mot de passe changé. Tes autres appareils devront se reconnecter.</Info>}
      {!ouvert ? (
        <button
          type="button"
          className="lien-secondaire self-start"
          onClick={() => {
            setOuvert(true)
            setReussi(false)
          }}
        >
          Changer mon mot de passe
        </button>
      ) : (
        <form onSubmit={soumettre} noValidate className="flex max-w-md flex-col gap-4">
          <Champ
            libelle="Mot de passe actuel"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            value={actuel}
            onChange={(e) => setActuel(e.target.value)}
          />
          <Champ
            libelle="Nouveau mot de passe"
            type="password"
            autoComplete="new-password"
            maxLength={128}
            aide={<CriteresMotDePasse regles={reglesMotDePasse(nouveau, contexte)} />}
            value={nouveau}
            onChange={(e) => setNouveau(e.target.value)}
          />
          <Champ
            libelle="Confirme le nouveau mot de passe"
            type="password"
            autoComplete="new-password"
            maxLength={128}
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
          {erreur && <Alerte>{erreur}</Alerte>}
          <div className="flex flex-wrap items-center gap-6">
            <button type="submit" disabled={enCours} className="bouton-principal disabled:opacity-50">
              {enCours ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
            </button>
            <button type="button" className="lien-secondaire" onClick={fermer}>
              Annuler
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
