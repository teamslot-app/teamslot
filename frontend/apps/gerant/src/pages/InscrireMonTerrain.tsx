import { useEffect, useState } from 'react'
import { useAuth } from '@teamslot/ui/auth/useAuth'
import { dossierApi, messageProbleme, type Dossier } from '../dossier/api'
import FormulaireDossier, { Recapitulatif } from '../dossier/FormulaireDossier'
import Alerte from '@teamslot/ui/ui/Alerte'
import Info from '@teamslot/ui/ui/Info'
import FondVivant from '@teamslot/ui/ui/FondVivant'
import EnTetePage, { Chiffre } from '@teamslot/ui/ui/EnTetePage'
import Logo from '../ui/Logo'

type Chargement =
  | { etat: 'chargement' }
  | { etat: 'erreur'; message: string }
  | { etat: 'pret'; dossier: Dossier | null }

const dateLisible = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('fr-MA', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

/**
 * Décision du 13/11 : un compte connecté qui n'a pas (encore) le rôle VENUE_MANAGER inscrit son terrain ici ;
 * ce dossier EST la demande. SCRUM-146 : le formulaire (FormulaireDossier) et l'état du dossier
 * (en attente, refusé avec son motif, validé).
 */
export default function InscrireMonTerrain() {
  const { seDeconnecter } = useAuth()
  const [chargement, setChargement] = useState<Chargement>({ etat: 'chargement' })
  const [essai, setEssai] = useState(0)

  useEffect(() => {
    let actif = true
    dossierApi.lire().then((r) => {
      if (!actif) return
      if (r.ok) setChargement({ etat: 'pret', dossier: r.data })
      else if (r.probleme.status === 404) setChargement({ etat: 'pret', dossier: null }) // pas encore de dossier
      else setChargement({ etat: 'erreur', message: messageProbleme(r.probleme) })
    })
    return () => {
      actif = false
    }
  }, [essai])

  const relire = () => {
    setChargement({ etat: 'chargement' })
    setEssai((n) => n + 1)
  }
  const dossier = chargement.etat === 'pret' ? chargement.dossier : null

  return (
    <div className="relative isolate min-h-svh px-6 py-6 sm:px-12">
      <FondVivant />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Logo />
        <button type="button" onClick={seDeconnecter} className="lien-brassard">
          Se déconnecter
        </button>
      </div>
      <main className="mx-auto max-w-4xl py-12 sm:py-16">
        <EnTetePage
          surtitre={
            dossier?.status === 'EN_ATTENTE'
              ? 'Dossier en vérification'
              : dossier?.status === 'VALIDE'
                ? 'Dossier validé'
                : dossier?.status === 'REFUSE'
                  ? 'Dossier à corriger'
                  : 'Ton terrain sur TeamSlot'
          }
          titre="Inscris ton terrain"
          accroche="Un dossier, cinq étapes : un administrateur le vérifie, puis ton terrain apparaît chez les joueurs."
          chiffres={
            <>
              <Chiffre valeur="5" legende="étapes" />
              <Chiffre valeur="6" legende="photos au plus" />
              <Chiffre valeur="5 Mo" legende="par fichier" />
            </>
          }
        />

        {chargement.etat === 'chargement' && <p className="mt-8 text-sauge">Chargement de ton dossier…</p>}

        {chargement.etat === 'erreur' && (
          <div className="mt-8 flex flex-col items-start gap-4">
            <Alerte>{chargement.message}</Alerte>
            <button type="button" onClick={relire} className="brassard">
              Réessayer
            </button>
          </div>
        )}

        {chargement.etat === 'pret' && dossier?.status === 'EN_ATTENTE' && (
          <section className="mt-8 flex flex-col gap-6">
            <p className="flex items-center gap-3 font-titre text-2xl font-extrabold text-papier">
              <span aria-hidden="true" className="size-3 animate-pulse bg-citron motion-reduce:animate-none" />
              En attente de vérification
            </p>
            <Info>{`Dossier envoyé le ${dateLisible(dossier.submittedAt)} : un administrateur TeamSlot le vérifie.`}</Info>
            <p className="text-sauge">
              Tu recevras une notification dès qu’il sera validé ou refusé. Il n’est plus modifiable pendant la
              vérification.
            </p>
            <Recapitulatif dossier={dossier} />
          </section>
        )}

        {chargement.etat === 'pret' && dossier?.status === 'VALIDE' && (
          <section className="mt-8 flex flex-col gap-4">
            <Info>Ton terrain est validé : il apparaît maintenant chez les joueurs.</Info>
            <p className="text-sauge">
              Ton espace gérant s’ouvre au prochain renouvellement de ta session, dans 15 minutes au plus. Pour
              l’ouvrir tout de suite, déconnecte-toi puis reconnecte-toi.
            </p>
          </section>
        )}

        {chargement.etat === 'pret' && (dossier === null || dossier.status === 'BROUILLON' || dossier.status === 'REFUSE') && (
          <section className="mt-8 flex flex-col gap-8">
            {dossier === null && (
              <p className="text-lg text-sauge">
                Ton compte est prêt. Pour ouvrir ton espace gérant, envoie le dossier de ton terrain : un
                administrateur TeamSlot le vérifie, puis ton terrain apparaît chez les joueurs. Ton brouillon est
                enregistré à chaque étape : tu peux t’arrêter et revenir plus tard.
              </p>
            )}
            {dossier?.status === 'REFUSE' && (
              <div className="flex flex-col gap-2 border-l-2 border-alerte pl-4">
                <Alerte>Ton dossier a été refusé.</Alerte>
                {dossier.refusalReason && (
                  <p className="text-sauge">
                    <span className="font-semibold text-papier">Motif : </span>
                    {dossier.refusalReason}
                  </p>
                )}
                <p className="text-sauge">Corrige ce qui est demandé, puis renvoie ton dossier.</p>
              </div>
            )}
            <FormulaireDossier
              dossier={dossier}
              onDossier={(d) => setChargement({ etat: 'pret', dossier: d })}
              onRelire={relire}
            />
          </section>
        )}
      </main>
    </div>
  )
}
