import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import Alerte from '../ui/Alerte'
import Champ from '../ui/Champ'
import Info from '../ui/Info'

const lireProfil = () => api.identity.GET('/api/v1/users/me')
type ProfilUtilisateur = NonNullable<Awaited<ReturnType<typeof lireProfil>>['data']>

const SURNOM_MAX = 40

/**
 * SCRUM-95, repris de apps/web (SCRUM-154) : mon profil. Aucun identifiant envoyé : le serveur lit le compte dans
 * le jeton. Seul le surnom se modifie ; le serveur revérifie tout (1 à 40 caractères, tout autre champ refusé).
 */
export default function Profil() {
  // undefined : chargement ; null : erreur
  const [profil, setProfil] = useState<ProfilUtilisateur | null | undefined>(undefined)
  const [surnom, setSurnom] = useState('')
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'enregistre' | 'erreur'>('repos')

  useEffect(() => {
    let annule = false // la page quittée avant la réponse ne doit plus rien afficher
    lireProfil()
      .then(({ data }) => {
        if (annule) return
        setProfil(data ?? null)
        setSurnom(data?.displayName ?? '')
      })
      .catch(() => {
        if (!annule) setProfil(null)
      })
    return () => {
      annule = true
    }
  }, [])

  const propre = surnom.trim()
  const valide = propre.length >= 1 && propre.length <= SURNOM_MAX

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (!valide) return
    setEtat('envoi')
    try {
      // Seul displayName est envoyé : jamais le profil entier (le serveur refuserait tout autre champ)
      const { data } = await api.identity.PATCH('/api/v1/users/me', { body: { displayName: propre } })
      if (!data) {
        setEtat('erreur')
        return
      }
      setProfil(data)
      setSurnom(data.displayName ?? propre)
      setEtat('enregistre')
    } catch {
      setEtat('erreur')
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-5 py-12 sm:px-8">
      <h1 className="text-4xl font-extrabold tracking-tight text-papier">Mon profil</h1>
      <div className="mt-8" aria-live="polite">
        {profil === undefined && <p className="text-sauge">Chargement…</p>}
        {profil === null && <Alerte>Impossible de charger ton profil. Réessaie dans un instant.</Alerte>}
      </div>
      {profil && (
        <div className="flex flex-col gap-8">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
            <dt className="font-semibold text-papier">Téléphone</dt>
            <dd className="text-sauge">{profil.phone}</dd>
          </dl>
          <p className="max-w-md text-sm text-sauge">
            Ton numéro reste privé : il n’est jamais montré aux autres joueurs, ni dans la recherche.
          </p>
          <form onSubmit={enregistrer} noValidate className="flex flex-col gap-4">
            <Champ
              libelle="Surnom"
              name="displayName"
              autoComplete="nickname"
              maxLength={SURNOM_MAX}
              value={surnom}
              aide="C’est le nom que voient les autres joueurs (1 à 40 caractères)."
              erreur={surnom !== '' && !valide ? '1 à 40 caractères.' : null}
              onChange={(e) => {
                setSurnom(e.target.value)
                setEtat('repos')
              }}
            />
            <button
              type="submit"
              disabled={!valide || etat === 'envoi'}
              className="bouton-principal self-start disabled:opacity-50"
            >
              {etat === 'envoi' ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </form>
          {etat === 'enregistre' && <Info>Surnom enregistré.</Info>}
          {etat === 'erreur' && (
            <Alerte>Surnom non enregistré : 1 à 40 caractères, ou serveur injoignable. Réessaie.</Alerte>
          )}
        </div>
      )}
    </main>
  )
}
