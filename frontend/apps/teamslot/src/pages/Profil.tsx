import { useEffect, useState, type FormEvent } from 'react'
import { api } from '@teamslot/ui/api'
import Alerte from '@teamslot/ui/ui/Alerte'
import EnTetePage from '@teamslot/ui/ui/EnTetePage'
import Champ from '@teamslot/ui/ui/Champ'
import Info from '@teamslot/ui/ui/Info'
import { masquerTelephone } from '@teamslot/ui/telephone'
import ChangerMotDePasse from '../profil/ChangerMotDePasse'
import PhotoProfil from '../profil/PhotoProfil'

const lireProfil = () => api.identity.GET('/api/v1/users/me')
type ProfilUtilisateur = NonNullable<Awaited<ReturnType<typeof lireProfil>>['data']>
const lireStats = () => api.review.GET('/api/v1/players/me/stats')
type MesStats = NonNullable<Awaited<ReturnType<typeof lireStats>>['data']>

const SURNOM_MAX = 40

/**
 * SCRUM-95, repris de apps/web (SCRUM-154) : mon profil, avec une « carte de joueur » qui montre ce que voient les
 * autres (le surnom seulement). Le numéro est masqué par défaut à l'écran (partage d'écran, démo). Aucun identifiant envoyé : le serveur lit le compte dans
 * le jeton. Seul le surnom se modifie ; le serveur revérifie tout (1 à 40 caractères, tout autre champ refusé).
 */
export default function Profil() {
  // undefined : chargement ; null : erreur
  const [profil, setProfil] = useState<ProfilUtilisateur | null | undefined>(undefined)
  const [surnom, setSurnom] = useState('')
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'enregistre' | 'erreur' | 'pris'>('repos')
  const [numeroVisible, setNumeroVisible] = useState(false)
  // SCRUM-166 : null tant que review-service n'a pas répondu (ou s'il est absent) : la section reste cachée
  const [stats, setStats] = useState<MesStats | null>(null)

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
    lireStats()
      .then(({ data }) => {
        if (!annule) setStats(data ?? null)
      })
      .catch(() => {
        // Statistiques indisponibles : le profil reste utilisable, sans la section.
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
      const { data, response } = await api.identity.PATCH('/api/v1/users/me', { body: { displayName: propre } })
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

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Ton compte"
        titre="Mon profil"
        accroche="Les autres joueurs voient ta photo, ton surnom et tes statistiques de jeu. Ton numéro reste entre toi et TeamSlot."
      />
      <div className="mt-10" aria-live="polite">
        {profil === undefined && <p className="text-sauge">Chargement…</p>}
        {profil === null && <Alerte>Impossible de charger ton profil. Réessaie dans un instant.</Alerte>}
      </div>
      {profil && (
        <div className="grid gap-12 lg:grid-cols-[20rem_1fr]">
          <section aria-label="Ce que voient les autres joueurs" className="flex flex-col gap-5 border border-sauge/20 bg-nuit-claire/80 p-6">
            <p className="text-xs tracking-[0.2em] text-sauge uppercase">Ta carte de joueur</p>
            <PhotoProfil id={profil.id} nom={profil.displayName ?? propre} />
            <p className="font-titre text-3xl font-extrabold break-words text-papier">{profil.displayName ?? 'Sans surnom'}</p>
            <p className="text-sm text-sauge">Les autres voient ta photo, ton surnom et tes statistiques de jeu, jamais ton numéro.</p>
          </section>


          <div className="flex flex-col gap-10">
            {stats && (
              <section aria-labelledby="titre-stats" className="flex flex-col gap-4">
                <h2 id="titre-stats" className="text-sm font-semibold tracking-[0.2em] text-citron uppercase">
                  Mes statistiques
                </h2>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <Statistique libelle="Matchs joués" valeur={stats.matchesPlayed} />
                  <Statistique libelle="Victoires" valeur={stats.wins} />
                  <Statistique libelle="Élu MVP" valeur={stats.mvpCount} />
                  <Statistique
                    libelle="Fiabilité"
                    valeur={stats.reliabilityScore == null ? 'Nouveau' : `${stats.reliabilityScore} %`}
                  />
                  <Statistique libelle="Absences" valeur={stats.noShowCount} />
                </dl>
                <p className="max-w-xl text-sm text-sauge">
                  Les autres joueurs voient tes matchs, tes titres de MVP et ta fiabilité, jamais le détail de tes
                  absences. La fiabilité apparaît après 3 matchs.
                </p>
              </section>
            )}

            <form onSubmit={enregistrer} noValidate className="flex flex-col gap-4">
              <Champ
                libelle="Surnom"
                name="displayName"
                autoComplete="nickname"
                maxLength={SURNOM_MAX}
                value={surnom}
                aide="C’est le nom que voient les autres joueurs (1 à 40 caractères). Il est unique."
                erreur={surnom !== '' && !valide ? '1 à 40 caractères.' : etat === 'pris' ? 'Ce surnom est déjà pris. Choisis-en un autre.' : null}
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
              {etat === 'enregistre' && <Info>Surnom enregistré.</Info>}
              {etat === 'erreur' && (
                <Alerte>Surnom non enregistré : 1 à 40 caractères, ou serveur injoignable. Réessaie.</Alerte>
              )}
            </form>

            <ChangerMotDePasse
              contexte={{ nom: profil.displayName ?? '', email: profil.email ?? '', telephone: profil.phone }}
            />

            <section aria-labelledby="titre-telephone" className="flex flex-col gap-3 border-t border-sauge/15 pt-8">
              <h2 id="titre-telephone" className="text-sm font-semibold tracking-[0.2em] text-citron uppercase">
                Téléphone
              </h2>
              <p className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <span className="font-titre text-2xl font-extrabold text-papier tabular-nums">
                  {numeroVisible ? profil.phone : masquerTelephone(profil.phone)}
                </span>
                <button
                  type="button"
                  aria-pressed={numeroVisible}
                  onClick={() => setNumeroVisible((v) => !v)}
                  className="lien-secondaire"
                >
                  {numeroVisible ? 'Masquer le numéro' : 'Afficher le numéro'}
                </button>
              </p>
              <p className="max-w-md text-sm text-sauge">
                Ton numéro reste privé : il n’est jamais montré aux autres joueurs, ni dans la recherche. Il est masqué
                ici aussi, au cas où tu partages ton écran.
              </p>
            </section>
          </div>
        </div>
      )}
    </main>
  )
}

function Statistique({ libelle, valeur }: { libelle: string; valeur: string | number }) {
  return (
    <div className="border border-sauge/20 bg-nuit-claire/80 p-4">
      <dt className="text-xs tracking-[0.2em] text-sauge uppercase">{libelle}</dt>
      <dd className="mt-2 font-titre text-3xl font-extrabold text-papier tabular-nums">{valeur}</dd>
    </div>
  )
}
