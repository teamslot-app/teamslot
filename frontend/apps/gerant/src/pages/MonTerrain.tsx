import { Link } from 'react-router-dom'
import { Cadre } from '../espace/Cadre'
import { Chiffre } from '@teamslot/ui/ui/EnTetePage'

const nombre = (centimes: number) =>
  new Intl.NumberFormat('fr-MA', { minimumFractionDigits: centimes % 100 ? 2 : 0 }).format(centimes / 100)
const dirhams = (centimes: number) => `${nombre(centimes)} MAD`
const pluriel = (n: number, mot: string) => `${mot}${n > 1 ? 's' : ''}`

/** SCRUM-141 — « Mon terrain » : ce que les joueurs voient de mon terrain, tel que validé par l'administrateur. */
export default function MonTerrain() {
  return (
    <Cadre
      surtitre="Ton terrain sur TeamSlot"
      titre="Mon terrain"
      accroche="Ce que les joueurs voient de ton terrain, tel que l’administrateur l’a validé."
      chiffres={(dossier) => (
        <>
          {dossier.pricePerHour && <Chiffre valeur={nombre(dossier.pricePerHour.amount)} legende="MAD l’heure" />}
          <Chiffre
            valeur={String(dossier.equipment?.length ?? 0)}
            legende={pluriel(dossier.equipment?.length ?? 0, 'équipement')}
          />
          <Chiffre valeur={String(dossier.photos.length)} legende={pluriel(dossier.photos.length, 'photo')} />
        </>
      )}
    >
      {(_, dossier) => (
        <div className="grid gap-10 lg:grid-cols-[1fr_18rem]">
          <section aria-labelledby="titre-fiche" className="flex flex-col gap-4">
            <h2 id="titre-fiche" className="text-xs font-semibold tracking-[0.2em] text-sauge uppercase">
              Fiche du terrain
            </h2>
            <dl className="grid gap-x-6 gap-y-3 border border-sauge/20 bg-nuit-claire/80 p-6 sm:grid-cols-[12rem_1fr]">
              <Ligne terme="Nom">{dossier.name}</Ligne>
              {dossier.description && <Ligne terme="Description">{dossier.description}</Ligne>}
              <Ligne terme="Adresse">{dossier.address}</Ligne>
              <Ligne terme="Prix d’une heure">
                {dossier.pricePerHour ? dirhams(dossier.pricePerHour.amount) : undefined}
              </Ligne>
              <Ligne terme="Paiement sur place">{dossier.acceptsOnSitePayment ? 'Accepté' : 'Non'}</Ligne>
              <Ligne terme="Équipements">
                {dossier.equipment?.length
                  ? dossier.equipment.map((e) => `${e.name} (+${dirhams(e.extraPrice.amount)})`).join(', ')
                  : 'Aucun'}
              </Ligne>
              <Ligne terme="Photos">{`${dossier.photos.length}`}</Ligne>
            </dl>
            <p className="max-w-xl text-sm text-sauge">
              Ces informations viennent de ton dossier validé. Pour les changer, contacte un administrateur TeamSlot.
            </p>
          </section>
          <section aria-labelledby="titre-suite" className="flex flex-col items-start gap-5 lg:border-l lg:border-sauge/15 lg:pl-8">
            <h2 id="titre-suite" className="text-xs font-semibold tracking-[0.2em] text-sauge uppercase">
              Et maintenant
            </h2>
            <p className="text-sauge">Publie les heures où ton terrain est libre : les joueurs pourront les réserver.</p>
            <Link to="/creneaux" className="brassard">
              Publier des créneaux
            </Link>
            <Link to="/reservations" className="lien-brassard">
              Voir les réservations
            </Link>
          </section>
        </div>
      )}
    </Cadre>
  )
}

function Ligne({ terme, children }: { terme: string; children?: string }) {
  return (
    <div className="contents">
      <dt className="text-xs font-semibold tracking-widest text-sauge uppercase sm:pt-0.5">{terme}</dt>
      <dd className="text-papier">{children || '—'}</dd>
    </div>
  )
}
