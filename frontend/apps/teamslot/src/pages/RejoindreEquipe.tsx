import { useEffect, useState, type FormEvent } from 'react'
import type { TeamComponents } from '@teamslot/shared'
import { api } from '@teamslot/ui/api'
import Alerte from '@teamslot/ui/ui/Alerte'
import Champ from '@teamslot/ui/ui/Champ'
import Info from '@teamslot/ui/ui/Info'
import { lireCodeEquipe, messageDemande } from '../equipes'

type Team = TeamComponents['schemas']['Team']

/**
 * SCRUM-80 : demander à rejoindre une équipe avec le code ou le lien donné par son capitaine. L'équipe est montrée
 * avant l'envoi ; la demande arrive au capitaine et au vice-capitaine, qui décident. L'API n'a pas de recherche
 * d'équipe par nom : on ne rejoint que les équipes dont on a reçu le code.
 */
export default function RejoindreEquipe({ mesEquipes }: { mesEquipes: string[] }) {
  const [saisie, setSaisie] = useState(() => new URLSearchParams(window.location.search).get('rejoindre') ?? '')
  const [equipe, setEquipe] = useState<Team | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const [envoyee, setEnvoyee] = useState(false)
  // Arrivée par un lien d'invitation : l'équipe est cherchée tout de suite, sans rien envoyer.
  const [codeDuLien] = useState(() => lireCodeEquipe(saisie))

  useEffect(() => {
    if (!codeDuLien) return
    let annule = false
    lireEquipe(codeDuLien).then((r) => {
      if (annule) return
      if (typeof r === 'string') setErreur(r)
      else setEquipe(r)
    })
    return () => {
      annule = true
    }
  }, [codeDuLien])

  async function chercher(e: FormEvent) {
    e.preventDefault()
    const code = lireCodeEquipe(saisie)
    setEquipe(null)
    setEnvoyee(false)
    setErreur('')
    if (!code) {
      setErreur('Ce code n’est pas valable. Colle le code ou le lien donné par le capitaine.')
      return
    }
    setOccupe(true)
    const r = await lireEquipe(code)
    setOccupe(false)
    if (typeof r === 'string') setErreur(r)
    else setEquipe(r)
  }

  async function demander(id: string) {
    setOccupe(true)
    setErreur('')
    try {
      // Aucun corps : le serveur lit l'identité du joueur dans le jeton.
      const { response } = await api.team.POST('/api/v1/teams/{id}/join-requests', { params: { path: { id } } })
      if (response.ok) setEnvoyee(true)
      else setErreur(messageDemande(response.status))
    } catch {
      setErreur('Connexion impossible. Réessaie.')
    } finally {
      setOccupe(false)
    }
  }

  return (
    <section className="h-fit border border-sauge/20 bg-nuit-claire/80 p-6">
      <h2 className="mb-5 font-titre text-2xl font-bold text-papier">Rejoindre une équipe</h2>
      <form onSubmit={chercher} noValidate className="space-y-4">
        <Champ
          libelle="Code ou lien de l’équipe"
          value={saisie}
          maxLength={200}
          autoComplete="off"
          aide="Demande-le au capitaine : il est affiché sur la fiche de son équipe."
          onChange={(e) => {
            setSaisie(e.target.value)
            setErreur('')
          }}
        />
        <button type="submit" className="bouton-contour w-full" disabled={occupe || saisie.trim() === ''}>
          Trouver l’équipe
        </button>
      </form>
      <div aria-live="polite" className="mt-4 space-y-4">
        {erreur && <Alerte>{erreur}</Alerte>}
        {equipe && (
          <div className="space-y-3 border-t border-sauge/20 pt-4">
            <h3 className="font-titre text-2xl font-extrabold text-papier">{equipe.name}</h3>
            <p className="text-sauge">
              {[equipe.city, `${equipe.members?.length ?? 0} membre(s)`].filter(Boolean).join(' · ')}
            </p>
            {equipe.bio && <p className="text-sauge">{equipe.bio}</p>}
            {mesEquipes.includes(equipe.id) ? (
              <p className="text-citron">Tu fais déjà partie de cette équipe.</p>
            ) : envoyee ? (
              <Info>Demande envoyée : le capitaine doit l’accepter.</Info>
            ) : (
              <button type="button" disabled={occupe} className="bouton-principal w-full" onClick={() => void demander(equipe.id)}>
                Demander à rejoindre
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/** L'équipe, ou le message d'erreur à afficher. */
async function lireEquipe(id: string): Promise<Team | string> {
  try {
    const { data, response } = await api.team.GET('/api/v1/teams/{id}', { params: { path: { id } } })
    return data ?? messageDemande(response.status)
  } catch {
    return 'Connexion impossible. Réessaie.'
  }
}
