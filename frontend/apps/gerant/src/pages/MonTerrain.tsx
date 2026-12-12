import { Link } from 'react-router-dom'
import { Cadre } from '../espace/Cadre'

const dirhams = (centimes: number) =>
  `${new Intl.NumberFormat('fr-MA', { minimumFractionDigits: centimes % 100 ? 2 : 0 }).format(centimes / 100)} MAD`

/** SCRUM-141 — « Mon terrain » : ce que les joueurs voient de mon terrain, tel que validé par l'administrateur. */
export default function MonTerrain() {
  return (
    <Cadre titre="Mon terrain">
      {(_, dossier) => (
        <div className="flex flex-col gap-8">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[12rem_1fr]">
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
          <div className="flex flex-wrap gap-6">
            <Link to="/creneaux" className="brassard">
              Publier des créneaux
            </Link>
            <Link to="/reservations" className="lien-brassard">
              Voir les réservations
            </Link>
          </div>
        </div>
      )}
    </Cadre>
  )
}

function Ligne({ terme, children }: { terme: string; children?: string }) {
  return (
    <div className="contents">
      <dt className="font-semibold text-papier">{terme}</dt>
      <dd className="text-sauge">{children || '—'}</dd>
    </div>
  )
}
