import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  lireDossier,
  MOTIF_MAX,
  MOTIF_MIN,
  refuserDossier,
  validerDossier,
  type DossierAdmin,
  type Echec,
} from '../admin/donnees'
import { formatChiffre, formatJour, formatMontant } from '../format'
import Alerte from '@teamslot/ui/ui/Alerte'
import { CLASSE_SAISIE } from '@teamslot/ui/ui/Champ'
import EnTetePage, { Chiffre } from '@teamslot/ui/ui/EnTetePage'
import Info from '@teamslot/ui/ui/Info'

const MESSAGES: Record<Echec, string> = {
  interdit: 'Action refusée : réservée aux administrateurs, et personne ne juge son propre dossier.',
  introuvable: 'Dossier introuvable : il n’existe pas ou n’a pas encore été envoyé.',
  'deja-juge': 'Ce dossier a déjà été jugé (validé ou refusé). Recharge la liste.',
  invalide: `Le motif doit faire entre ${MOTIF_MIN} et ${MOTIF_MAX} caractères.`,
  erreur: 'Le service ne répond pas. Réessaie dans un instant.',
}

type Decision =
  | { type: 'repos' }
  | { type: 'confirmer-validation' }
  | { type: 'envoi' }
  | { type: 'valide' }
  | { type: 'refuse' }
  | { type: 'erreur'; message: string }

const taille = (octets: number) =>
  octets >= 1024 * 1024 ? `${(octets / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo` : `${Math.ceil(octets / 1024)} Ko`

/**
 * SCRUM-162 : un dossier de terrain, pour l'administrateur. Même cadre que la page d'un match : retour, en-tête
 * « tableau d'affichage », contenu à gauche, décision à droite. Valider demande une confirmation (deux clics) ;
 * refuser demande un motif, lu par le propriétaire (texte brut, jamais interprété comme du HTML).
 * Photos et patente : liens présignés de quelques minutes donnés par l'API, jamais stockés.
 */
export default function AdminDossier() {
  const { id = '' } = useParams()
  // null : chargement
  const [dossier, setDossier] = useState<{ donnees: DossierAdmin } | { echec: Echec } | null>(null)
  const [decision, setDecision] = useState<Decision>({ type: 'repos' })
  const [motif, setMotif] = useState('')
  const [erreurMotif, setErreurMotif] = useState<string | null>(null)
  const idMotif = useId()

  useEffect(() => {
    let annule = false
    lireDossier(id).then((r) => {
      if (!annule) setDossier(r.ok ? { donnees: r.valeur } : { echec: r.echec })
    })
    return () => {
      annule = true
    }
  }, [id])

  if (dossier === null) return <Cadre titre="Dossier" accroche="Chargement du dossier…" />
  if ('echec' in dossier)
    return (
      <Cadre titre="Dossier" accroche="Le dossier n’a pas pu être affiché.">
        <div className="mt-8">
          <Alerte>{MESSAGES[dossier.echec]}</Alerte>
        </div>
      </Cadre>
    )

  const { application: d, photoLinks, patenteLink } = dossier.donnees
  const juge = decision.type === 'valide' || decision.type === 'refuse'
  const enAttente = d.status === 'EN_ATTENTE' && !juge

  async function valider() {
    if (decision.type === 'envoi') return
    setDecision({ type: 'envoi' })
    const r = await validerDossier(id)
    setDecision(r.ok ? { type: 'valide' } : { type: 'erreur', message: MESSAGES[r.echec] })
  }

  async function refuser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (decision.type === 'envoi') return
    const texte = motif.trim()
    if (texte.length < MOTIF_MIN || texte.length > MOTIF_MAX) {
      setErreurMotif(MESSAGES.invalide)
      return
    }
    setErreurMotif(null)
    setDecision({ type: 'envoi' })
    const r = await refuserDossier(id, texte)
    setDecision(r.ok ? { type: 'refuse' } : { type: 'erreur', message: MESSAGES[r.echec] })
  }

  const statut = decision.type === 'valide' ? 'Validé' : decision.type === 'refuse' ? 'Refusé' : STATUTS[d.status]

  return (
    <Cadre
      surtitre={`Dossier · ${statut}`}
      titre={d.name ?? 'Dossier'}
      accroche={d.address ?? 'Adresse non renseignée'}
      chiffres={
        <>
          {d.pricePerHour && (
            <Chiffre valeur={`${formatChiffre(d.pricePerHour)} ${d.pricePerHour.currency}`} legende="par heure" />
          )}
          <Chiffre valeur={String(photoLinks.length)} legende={photoLinks.length > 1 ? 'photos' : 'photo'} />
          <Chiffre valeur={d.acceptsOnSitePayment ? 'Oui' : 'Non'} legende="paiement sur place" />
        </>
      }
    >
      <div className="mt-4 grid gap-x-12 lg:grid-cols-[1fr_22rem] lg:items-start">
        <div>
          <Section titre="Description">
            <p className="whitespace-pre-line text-papier">{d.description || 'Aucune description.'}</p>
            {d.submittedAt && (
              <p className="text-xs tracking-widest text-sauge uppercase">Envoyé le {formatJour(d.submittedAt)}</p>
            )}
          </Section>

          <Section titre="Équipements">
            {d.equipment && d.equipment.length > 0 ? (
              <ul className="divide-y divide-sauge/15 border-y border-sauge/15">
                {d.equipment.map((e) => (
                  <li key={e.name} className="flex min-h-12 items-center justify-between gap-4 py-2">
                    <span className="font-semibold text-papier">{e.name}</span>
                    <span className="text-sm">+ {formatMontant(e.extraPrice)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sauge">Aucun équipement proposé.</p>
            )}
          </Section>

          <Section titre="Photos">
            {photoLinks.length > 0 ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photoLinks.map((p, i) => (
                  <li key={p.photoId}>
                    <a href={p.url} target="_blank" rel="noreferrer noopener" className="block border border-sauge/15 hover:border-citron">
                      <img
                        src={p.url}
                        alt={`Photo ${i + 1} sur ${photoLinks.length} du terrain`}
                        loading="lazy"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sauge">Aucune photo.</p>
            )}
            <p className="text-sm text-sauge">Les liens expirent après quelques minutes : recharge la page pour les renouveler.</p>
          </Section>

          <Section titre="Patente">
            {patenteLink && d.patente ? (
              <p>
                <a href={patenteLink.url} target="_blank" rel="noreferrer noopener" className="lien-secondaire">
                  Ouvrir la patente ({d.patente.contentType === 'application/pdf' ? 'PDF' : 'image'}, {taille(d.patente.sizeBytes)})
                </a>
              </p>
            ) : (
              <p className="text-sauge">Aucune patente déposée.</p>
            )}
          </Section>
        </div>

        <aside>
          <Section titre="Décision">
            {decision.type === 'valide' && (
              <Info>Dossier validé : le terrain est publié et le propriétaire devient gérant.</Info>
            )}
            {decision.type === 'refuse' && <Info>Dossier refusé : le propriétaire voit ton motif et peut corriger.</Info>}
            {!enAttente && !juge && <p className="text-sauge">Ce dossier n’attend plus de décision ({STATUTS[d.status]}).</p>}

            {enAttente && (
              <>
                {decision.type === 'confirmer-validation' || decision.type === 'envoi' ? (
                  <div role="group" aria-label="Confirmer la validation" className="flex flex-wrap items-center gap-4">
                    <span className="text-papier">Publier ce terrain ?</span>
                    <button type="button" onClick={valider} disabled={decision.type === 'envoi'} className="bouton-principal disabled:opacity-50">
                      Oui, valider
                    </button>
                    <button type="button" onClick={() => setDecision({ type: 'repos' })} className="lien-secondaire">
                      Non, attendre
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setDecision({ type: 'confirmer-validation' })} className="bouton-principal self-start">
                    Valider le dossier
                    <svg aria-hidden="true" viewBox="0 0 20 20" className="bouton-principal-fleche" strokeWidth="2">
                      <path d="m4 10.5 4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                )}

                <form onSubmit={refuser} noValidate className="mt-6 flex flex-col gap-3 border-t border-sauge/15 pt-6">
                  <label htmlFor={idMotif} className="text-sm font-semibold text-papier">
                    Motif du refus
                  </label>
                  <textarea
                    id={idMotif}
                    value={motif}
                    onChange={(e) => setMotif(e.target.value)}
                    maxLength={MOTIF_MAX}
                    rows={4}
                    aria-describedby={`${idMotif}-aide`}
                    aria-invalid={erreurMotif ? true : undefined}
                    placeholder="Ex. : la patente est illisible, merci de déposer un scan net."
                    className={`${CLASSE_SAISIE} py-3 ${erreurMotif ? 'border-alerte' : 'border-sauge/35 hover:border-sauge/60'}`}
                  />
                  <p id={`${idMotif}-aide`} className="text-sm text-sauge">
                    Lu par le propriétaire pour corriger son dossier. {motif.trim().length}/{MOTIF_MAX} caractères, {MOTIF_MIN} au moins.
                  </p>
                  {erreurMotif && <p className="text-sm font-medium text-alerte">{erreurMotif}</p>}
                  <button type="submit" disabled={decision.type === 'envoi'} className="bouton-contour self-start disabled:opacity-50">
                    Refuser le dossier
                  </button>
                </form>
              </>
            )}

            {decision.type === 'erreur' && <Alerte>{decision.message}</Alerte>}
            {juge && (
              <Link to="/admin" className="lien-secondaire">
                Retour aux dossiers
              </Link>
            )}
          </Section>
        </aside>
      </div>
    </Cadre>
  )
}

const STATUTS: Record<DossierAdmin['application']['status'], string> = {
  BROUILLON: 'Brouillon',
  EN_ATTENTE: 'En attente',
  VALIDE: 'Validé',
  REFUSE: 'Refusé',
}

type PropsCadre = { surtitre?: string; titre: string; accroche: ReactNode; chiffres?: ReactNode; children?: ReactNode }

function Cadre({ surtitre = 'Dossier', titre, accroche, chiffres, children }: PropsCadre) {
  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <p className="mb-8">
        <Link to="/admin" className="lien-secondaire">
          ← Dossiers
        </Link>
      </p>
      <EnTetePage surtitre={surtitre} titre={titre} accroche={accroche} chiffres={chiffres} />
      {children}
    </main>
  )
}

/** Une rubrique de la page : petit titre en capitales citron, comme les surtitres. */
function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="mt-10 flex flex-col gap-4">
      <h2 className="text-sm font-semibold tracking-[0.2em] text-citron uppercase">{titre}</h2>
      {children}
    </section>
  )
}
