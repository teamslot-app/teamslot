import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import Alerte from '@teamslot/ui/ui/Alerte'
import Champ, { CLASSE_SAISIE } from '@teamslot/ui/ui/Champ'
import Info from '@teamslot/ui/ui/Info'
import { dossierApi, messageProbleme, type Brouillon, type Dossier, type Probleme } from './api'
import CarteOsm from './CarteOsm'
import {
  centimes,
  coordonnee,
  enDirhams,
  EQUIPEMENTS_MAX,
  ETAPES,
  etapeDesManques,
  LONGUEURS,
  PHOTOS_MAX,
  refusFichier,
  tailleLisible,
  TYPES_PATENTE,
  TYPES_PHOTO,
  type NumeroEtape,
} from './regles'

type Equipement = { nom: string; prix: string }
type Champs = {
  nom: string
  description: string
  prix: string
  surPlace: boolean
  equipements: Equipement[]
  adresse: string
  latitude: string
  longitude: string
}
type Erreurs = Partial<Record<'nom' | 'description' | 'prix' | 'equipements' | 'adresse' | 'position', string>>

function depuisDossier(d: Dossier | null): Champs {
  return {
    nom: d?.name ?? '',
    description: d?.description ?? '',
    prix: enDirhams(d?.pricePerHour?.amount),
    surPlace: d?.acceptsOnSitePayment ?? false,
    equipements: (d?.equipment ?? []).map((e) => ({ nom: e.name, prix: enDirhams(e.extraPrice.amount) })),
    adresse: d?.address ?? '',
    latitude: d?.latitude === undefined ? '' : String(d.latitude),
    longitude: d?.longitude === undefined ? '' : String(d.longitude),
  }
}

/**
 * On reprend un brouillon là où il s'est arrêté : première étape encore incomplète. Un dossier refusé
 * repart du début, pour relire chaque étape avec le motif du refus en tête.
 */
function etapeDeReprise(d: Dossier | null): NumeroEtape {
  if (!d || d.status === 'REFUSE' || !d.name || !d.pricePerHour) return 0
  if (!d.address || d.latitude === undefined || d.longitude === undefined) return 1
  if (d.photos.length === 0) return 2
  if (!d.patente) return 3
  return 4
}

type Props = {
  dossier: Dossier | null
  /** Le serveur a renvoyé un nouvel état du dossier (brouillon, envoi…). */
  onDossier: (dossier: Dossier) => void
  /** Le dossier n'est plus modifiable (409) : la page le relit. */
  onRelire: () => void
}

/**
 * SCRUM-146 — le dossier en cinq étapes. Le brouillon est enregistré SUR LE SERVEUR à chaque « Continuer »
 * (PUT /me), jamais dans le navigateur ; photos et patente partent dès qu'elles sont choisies.
 */
export default function FormulaireDossier({ dossier, onDossier, onRelire }: Props) {
  const [etape, setEtape] = useState<NumeroEtape>(() => etapeDeReprise(dossier))
  const [champs, setChamps] = useState<Champs>(() => depuisDossier(dossier))
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [erreur, setErreur] = useState<string | null>(null)
  const [erreurPhotos, setErreurPhotos] = useState<string | null>(null)
  const [erreurPatente, setErreurPatente] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [apercus, setApercus] = useState<Record<string, string>>({})
  const titre = useRef<HTMLHeadingElement>(null)
  const premierRendu = useRef(true)
  const urls = useRef<string[]>([])

  const photos = dossier?.photos ?? []
  const renvoi = dossier?.status === 'REFUSE'

  // Au changement d'étape, le focus va sur son titre (les lecteurs d'écran annoncent la nouvelle étape)
  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false
      return
    }
    titre.current?.focus()
  }, [etape])

  // Les aperçus sont des URL blob: locales : on les libère en quittant la page
  useEffect(() => {
    const liste = urls.current
    return () => liste.forEach((u) => URL.revokeObjectURL(u))
  }, [])

  const changer = <K extends keyof Champs>(cle: K, valeur: Champs[K]) => setChamps((c) => ({ ...c, [cle]: valeur }))

  /** Vérifie les champs des étapes 1 et 2 et construit le brouillon du contrat (VenueApplicationDraft). */
  function verifier(jusqua: NumeroEtape): { brouillon: Brouillon | null; erreurs: Erreurs; etape: NumeroEtape | null } {
    const e: Erreurs = {}
    const nom = champs.nom.trim()
    if (!nom) e.nom = 'Donne un nom à ton terrain.'
    else if (nom.length > LONGUEURS.nom) e.nom = `${LONGUEURS.nom} caractères au maximum.`
    if (champs.description.trim().length > LONGUEURS.description)
      e.description = `${LONGUEURS.description} caractères au maximum.`
    const prix = centimes(champs.prix)
    if (prix === null) e.prix = 'Indique le prix d’une heure en dirhams, par exemple 300 ou 250,50.'
    const equipements = champs.equipements.map((q) => ({ nom: q.nom.trim(), prix: centimes(q.prix) }))
    if (equipements.some((q) => !q.nom || q.nom.length > LONGUEURS.equipement || q.prix === null))
      e.equipements = 'Chaque équipement a besoin d’un nom et d’un prix (0 s’il est gratuit).'

    const adresse = champs.adresse.trim()
    const latitude = champs.latitude.trim() ? coordonnee(champs.latitude, 90) : undefined
    const longitude = champs.longitude.trim() ? coordonnee(champs.longitude, 180) : undefined
    if (jusqua >= 1) {
      if (!adresse) e.adresse = 'Indique l’adresse du terrain.'
      else if (adresse.length > LONGUEURS.adresse) e.adresse = `${LONGUEURS.adresse} caractères au maximum.`
      if (latitude == null || longitude == null)
        e.position = 'Place le terrain sur la carte, ou saisis une latitude (−90 à 90) et une longitude (−180 à 180).'
    }

    const premiere = e.nom || e.description || e.prix || e.equipements ? 0 : e.adresse || e.position ? 1 : null
    if (premiere !== null) return { brouillon: null, erreurs: e, etape: premiere }
    return {
      erreurs: {},
      etape: null,
      brouillon: {
        name: nom,
        description: champs.description.trim() || undefined,
        address: adresse || undefined,
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        pricePerHour: { amount: prix as number, currency: 'MAD' },
        acceptsOnSitePayment: champs.surPlace,
        equipment: equipements.map((q) => ({ name: q.nom, extraPrice: { amount: q.prix as number, currency: 'MAD' } })),
      },
    }
  }

  function traiter(p: Probleme, afficher: (m: string) => void) {
    if (p.type === 'application-not-editable') return onRelire()
    afficher(messageProbleme(p))
  }

  async function enregistrerEtContinuer(evenement: FormEvent) {
    evenement.preventDefault()
    setErreur(null)
    const resultat = verifier(etape)
    setErreurs(resultat.erreurs)
    if (!resultat.brouillon) {
      if (resultat.etape !== null && resultat.etape !== etape) setEtape(resultat.etape)
      return
    }
    setEnCours(true)
    const reponse = await dossierApi.enregistrer(resultat.brouillon)
    setEnCours(false)
    if (!reponse.ok) return traiter(reponse.probleme, setErreur)
    onDossier(reponse.data)
    setEtape((etape + 1) as NumeroEtape)
  }

  async function ajouterPhotos(evenement: ChangeEvent<HTMLInputElement>) {
    const choisies = Array.from(evenement.target.files ?? [])
    evenement.target.value = '' // pour pouvoir rechoisir le même fichier après une erreur
    setErreurPhotos(null)
    if (!dossier) return
    const place = PHOTOS_MAX - photos.length
    const refus: string[] = []
    if (choisies.length > place) refus.push(`${PHOTOS_MAX} photos au maximum : ${choisies.length - place} n’ont pas été ajoutées.`)
    let courant = dossier
    setEnCours(true)
    for (const fichier of choisies.slice(0, Math.max(0, place))) {
      const refusLocal = refusFichier(fichier, TYPES_PHOTO, 'une photo JPEG, PNG ou WebP')
      if (refusLocal) {
        refus.push(refusLocal)
        continue
      }
      const reponse = await dossierApi.ajouterPhoto(fichier)
      if (!reponse.ok) {
        if (reponse.probleme.type === 'application-not-editable') {
          setEnCours(false)
          return onRelire()
        }
        refus.push(`« ${fichier.name} » : ${messageProbleme(reponse.probleme)}`)
        continue
      }
      courant = { ...courant, photos: [...courant.photos, reponse.data] }
      onDossier(courant)
      if (typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(fichier)
        urls.current.push(url)
        setApercus((a) => ({ ...a, [reponse.data.id]: url }))
      }
    }
    setEnCours(false)
    if (refus.length) setErreurPhotos(refus.join(' '))
  }

  async function retirerPhoto(photoId: string) {
    if (!dossier) return
    setErreurPhotos(null)
    setEnCours(true)
    const reponse = await dossierApi.retirerPhoto(photoId)
    setEnCours(false)
    if (!reponse.ok) return traiter(reponse.probleme, setErreurPhotos)
    onDossier({ ...dossier, photos: dossier.photos.filter((p) => p.id !== photoId) })
  }

  async function deposerPatente(evenement: ChangeEvent<HTMLInputElement>) {
    const fichier = evenement.target.files?.[0]
    evenement.target.value = ''
    setErreurPatente(null)
    if (!fichier || !dossier) return
    const refusLocal = refusFichier(fichier, TYPES_PATENTE, 'un PDF, un JPEG ou un PNG')
    if (refusLocal) return setErreurPatente(refusLocal)
    setEnCours(true)
    const reponse = await dossierApi.deposerPatente(fichier)
    setEnCours(false)
    if (!reponse.ok) return traiter(reponse.probleme, setErreurPatente)
    onDossier({ ...dossier, patente: reponse.data })
  }

  function continuerFichiers() {
    if (etape === 2 && photos.length === 0) return setErreurPhotos('Ajoute au moins une photo du terrain.')
    if (etape === 3 && !dossier?.patente) return setErreurPatente('Dépose ta patente pour continuer.')
    setEtape((etape + 1) as NumeroEtape)
  }

  async function envoyer() {
    setErreur(null)
    setEnCours(true)
    const reponse = await dossierApi.envoyer()
    setEnCours(false)
    if (reponse.ok) return onDossier(reponse.data)
    const p = reponse.probleme
    if (p.type === 'application-incomplete') {
      setErreur(`Il manque encore : ${(p.missing ?? []).join(', ')}.`)
      return setEtape(etapeDesManques(p.missing ?? []))
    }
    traiter(p, setErreur)
  }

  const retour = () => {
    setErreur(null)
    setEtape((etape - 1) as NumeroEtape)
  }
  const position =
    coordonnee(champs.latitude, 90) !== null && coordonnee(champs.longitude, 180) !== null
      ? { latitude: Number(coordonnee(champs.latitude, 90)), longitude: Number(coordonnee(champs.longitude, 180)) }
      : null

  return (
    <div className="flex flex-col gap-8">
      <ol aria-label="Étapes du dossier" className="grid grid-cols-5 gap-px border border-sauge/15 bg-sauge/15">
        {ETAPES.map((nom, i) => (
          <li
            key={nom}
            aria-current={i === etape ? 'step' : undefined}
            className={`flex flex-col gap-1 border-b-2 px-3 py-3 ${
              i === etape
                ? 'border-citron bg-nuit-claire text-papier'
                : i < etape
                  ? 'border-citron/40 bg-nuit text-sauge'
                  : 'border-transparent bg-nuit text-sauge/60'
            }`}
          >
            {/* le numéro est dessiné par la CSS (::before) : il ne s'ajoute pas au texte lu de l'étape */}
            <span
              aria-hidden="true"
              data-numero={i < etape ? '✓' : String(i + 1).padStart(2, '0')}
              className={`etape-numero font-titre text-2xl leading-none font-extrabold tabular-nums ${i === etape ? 'text-citron' : ''}`}
            />
            <span className="text-xs tracking-wide max-sm:sr-only">
              {i + 1}. {nom}
              {i < etape && <span className="sr-only"> (faite)</span>}
            </span>
          </li>
        ))}
      </ol>

      <h2 ref={titre} tabIndex={-1} className="text-2xl font-extrabold text-papier focus:outline-none">
        {etape + 1}. {ETAPES[etape]}
      </h2>

      {etape <= 1 && (
        <form noValidate onSubmit={enregistrerEtContinuer} className="flex flex-col gap-5">
          {etape === 0 ? (
            <>
              <Champ
                libelle="Nom du terrain"
                value={champs.nom}
                onChange={(e) => changer('nom', e.target.value)}
                maxLength={LONGUEURS.nom}
                erreur={erreurs.nom}
                autoComplete="off"
              />
              <ZoneTexte
                libelle="Description (facultatif)"
                aide="Surface, éclairage, vestiaires… ce que les joueurs doivent savoir."
                value={champs.description}
                onChange={(v) => changer('description', v)}
                erreur={erreurs.description}
              />
              <Champ
                libelle="Prix d’une heure (MAD)"
                inputMode="decimal"
                value={champs.prix}
                onChange={(e) => changer('prix', e.target.value)}
                erreur={erreurs.prix}
                aide="Le prix affiché aux joueurs est toujours calculé par le serveur à partir de ce montant."
              />
              <label className="flex min-h-11 items-center gap-3 text-papier">
                <input
                  type="checkbox"
                  checked={champs.surPlace}
                  onChange={(e) => changer('surPlace', e.target.checked)}
                  className="size-5 accent-citron"
                />
                J’accepte le paiement sur place
              </label>
              <Equipements
                liste={champs.equipements}
                onChange={(liste) => changer('equipements', liste)}
                erreur={erreurs.equipements}
              />
            </>
          ) : (
            <>
              <Champ
                libelle="Adresse du terrain"
                value={champs.adresse}
                onChange={(e) => changer('adresse', e.target.value)}
                maxLength={LONGUEURS.adresse}
                erreur={erreurs.adresse}
                autoComplete="street-address"
              />
              <p className="text-sauge">
                Clique sur la carte à l’emplacement exact du terrain, ou saisis ses coordonnées ci-dessous.
              </p>
              <CarteOsm
                point={position}
                onChoisir={(p) =>
                  setChamps((c) => ({ ...c, latitude: String(p.latitude), longitude: String(p.longitude) }))
                }
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Champ
                  libelle="Latitude"
                  inputMode="decimal"
                  value={champs.latitude}
                  onChange={(e) => changer('latitude', e.target.value)}
                  erreur={erreurs.position}
                />
                <Champ
                  libelle="Longitude"
                  inputMode="decimal"
                  value={champs.longitude}
                  onChange={(e) => changer('longitude', e.target.value)}
                  aria-invalid={erreurs.position ? true : undefined}
                />
              </div>
            </>
          )}
          {erreur && <Alerte>{erreur}</Alerte>}
          <Navigation onRetour={etape > 0 ? retour : undefined} enCours={enCours}>
            <button type="submit" disabled={enCours} className="brassard disabled:opacity-60">
              {enCours ? 'Enregistrement…' : 'Enregistrer et continuer'}
            </button>
          </Navigation>
        </form>
      )}

      {etape === 2 && (
        <div className="flex flex-col gap-5">
          <p className="text-sauge">
            De 1 à {PHOTOS_MAX} photos (JPEG, PNG ou WebP, 5 Mo au plus chacune). Les informations cachées des photos,
            dont la position GPS, sont effacées par le serveur avant le stockage.
          </p>
          {photos.length > 0 && (
            <ul aria-label="Photos du dossier" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo, i) => (
                <li key={photo.id} className="flex flex-col gap-2 rounded-[3px] border border-sauge/25 p-2">
                  {apercus[photo.id] ? (
                    <img
                      src={apercus[photo.id]}
                      alt={`Photo ${i + 1} du terrain`}
                      className="aspect-[4/3] w-full rounded-[2px] object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] w-full items-center justify-center bg-gazon text-sm text-sauge">
                      Photo {i + 1} envoyée
                    </div>
                  )}
                  <span className="text-xs text-sauge">{tailleLisible(photo.sizeBytes)}</span>
                  <button
                    type="button"
                    onClick={() => retirerPhoto(photo.id)}
                    disabled={enCours}
                    className="lien-brassard self-start text-sm"
                  >
                    Retirer la photo {i + 1}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {photos.length < PHOTOS_MAX && (
            <div className="flex flex-wrap gap-4">
              <ChoixFichier
                libelle="Choisir des photos"
                accept={TYPES_PHOTO.join(',')}
                multiple
                onChange={ajouterPhotos}
                disabled={enCours}
              />
              <ChoixFichier
                libelle="Prendre une photo"
                accept="image/*"
                capture="environment"
                onChange={ajouterPhotos}
                disabled={enCours}
              />
            </div>
          )}
          {enCours && <Info>Envoi en cours…</Info>}
          {erreurPhotos && <Alerte>{erreurPhotos}</Alerte>}
          <Navigation onRetour={retour} enCours={enCours}>
            <button type="button" onClick={continuerFichiers} disabled={enCours} className="brassard disabled:opacity-60">
              Continuer
            </button>
          </Navigation>
        </div>
      )}

      {etape === 3 && (
        <div className="flex flex-col gap-5">
          <p className="text-sauge">
            Ta patente prouve que tu exploites ce terrain. Elle reste privée : seuls les administrateurs TeamSlot la
            voient. PDF, JPEG ou PNG, 5 Mo au plus.
          </p>
          {dossier?.patente && (
            <Info>{`Patente reçue (${libellePatente(dossier.patente.contentType)}, ${tailleLisible(dossier.patente.sizeBytes)}).`}</Info>
          )}
          <ChoixFichier
            libelle={dossier?.patente ? 'Remplacer ma patente' : 'Déposer ma patente'}
            accept={TYPES_PATENTE.join(',')}
            onChange={deposerPatente}
            disabled={enCours}
          />
          {erreurPatente && <Alerte>{erreurPatente}</Alerte>}
          <Navigation onRetour={retour} enCours={enCours}>
            <button type="button" onClick={continuerFichiers} disabled={enCours} className="brassard disabled:opacity-60">
              Continuer
            </button>
          </Navigation>
        </div>
      )}

      {etape === 4 && (
        <div className="flex flex-col gap-5">
          <Recapitulatif dossier={dossier} />
          {erreur && <Alerte>{erreur}</Alerte>}
          <Navigation onRetour={retour} enCours={enCours}>
            <button type="button" onClick={envoyer} disabled={enCours} className="brassard disabled:opacity-60">
              {enCours ? 'Envoi…' : renvoi ? 'Renvoyer mon dossier' : 'Envoyer mon dossier'}
            </button>
          </Navigation>
        </div>
      )}
    </div>
  )
}

const libellePatente = (type: string) => (type === 'application/pdf' ? 'PDF' : type === 'image/png' ? 'PNG' : 'JPEG')

/**
 * Récapitulatif avant l'envoi. Un champ obligatoire vide est signalé « Manquant » (en rouge, avec le mot : jamais la
 * couleur seule) ; un champ facultatif vide (la description) est simplement « Non renseignée ».
 * Obligatoires (comme le serveur) : nom, prix, adresse, position, au moins une photo, patente.
 */
export function Recapitulatif({ dossier }: { dossier: Dossier | null }) {
  const photos = dossier?.photos.length ?? 0
  const lignes: [string, ReactNode, 'obligatoire' | 'facultatif'][] = [
    ['Nom', dossier?.name, 'obligatoire'],
    ['Description', dossier?.description, 'facultatif'],
    ['Prix d’une heure', dossier?.pricePerHour ? `${enDirhams(dossier.pricePerHour.amount)} MAD` : undefined, 'obligatoire'],
    ['Paiement sur place', dossier?.acceptsOnSitePayment ? 'Accepté' : 'Non', 'obligatoire'],
    [
      'Équipements',
      dossier?.equipment?.length
        ? dossier.equipment.map((e) => `${e.name} (+${enDirhams(e.extraPrice.amount)} MAD)`).join(', ')
        : 'Aucun',
      'facultatif',
    ],
    ['Adresse', dossier?.address, 'obligatoire'],
    [
      'Position',
      dossier?.latitude !== undefined && dossier?.longitude !== undefined
        ? `${dossier.latitude}, ${dossier.longitude}`
        : undefined,
      'obligatoire',
    ],
    ['Photos', photos > 0 ? `${photos} / ${PHOTOS_MAX}` : undefined, 'obligatoire'],
    ['Patente', dossier?.patente ? 'Déposée' : undefined, 'obligatoire'],
  ]
  return (
    <dl className="grid gap-x-6 gap-y-3 border border-sauge/20 bg-nuit-claire/80 p-6 sm:grid-cols-[12rem_1fr]">
      {lignes.map(([terme, valeur, nature]) => (
        <div key={terme} className="contents">
          <dt className="text-xs font-semibold tracking-widest text-sauge uppercase sm:pt-0.5">{terme}</dt>
          {valeur ? (
            <dd className="text-papier">{valeur}</dd>
          ) : nature === 'facultatif' ? (
            <dd className="text-sauge">Non renseignée (facultatif)</dd>
          ) : (
            <dd className="text-alerte">Manquant</dd>
          )}
        </div>
      ))}
    </dl>
  )
}

function Navigation({ onRetour, enCours, children }: { onRetour?: () => void; enCours: boolean; children: ReactNode }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-6">
      {children}
      {onRetour && (
        <button type="button" onClick={onRetour} disabled={enCours} className="lien-brassard">
          Retour
        </button>
      )}
    </div>
  )
}

function ZoneTexte({
  libelle,
  aide,
  value,
  onChange,
  erreur,
}: {
  libelle: string
  aide: string
  value: string
  onChange: (valeur: string) => void
  erreur?: string
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-papier">
        {libelle}
      </label>
      <textarea
        id={id}
        rows={4}
        value={value}
        maxLength={LONGUEURS.description}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={`${id}-aide${erreur ? ` ${id}-erreur` : ''}`}
        aria-invalid={erreur ? true : undefined}
        className={`${CLASSE_SAISIE} py-3 ${erreur ? 'border-alerte' : 'border-sauge/35 hover:border-sauge/60'}`}
      />
      <p id={`${id}-aide`} className="text-sm text-sauge">
        {aide}
      </p>
      {erreur && (
        <p id={`${id}-erreur`} className="text-sm font-medium text-alerte">
          {erreur}
        </p>
      )}
    </div>
  )
}

function Equipements({
  liste,
  onChange,
  erreur,
}: {
  liste: Equipement[]
  onChange: (liste: Equipement[]) => void
  erreur?: string
}) {
  const modifier = (i: number, valeur: Partial<Equipement>) =>
    onChange(liste.map((q, j) => (j === i ? { ...q, ...valeur } : q)))
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-semibold text-papier">Équipements en option (facultatif)</legend>
      <p className="text-sm text-sauge">Par exemple des chasubles, avec leur supplément en dirhams.</p>
      {liste.map((q, i) => (
        <div key={i} className="grid items-end gap-3 sm:grid-cols-[1fr_10rem_auto]">
          <Champ
            libelle={`Équipement ${i + 1}`}
            value={q.nom}
            maxLength={LONGUEURS.equipement}
            onChange={(e) => modifier(i, { nom: e.target.value })}
          />
          <Champ
            libelle={`Supplément ${i + 1} (MAD)`}
            inputMode="decimal"
            value={q.prix}
            onChange={(e) => modifier(i, { prix: e.target.value })}
          />
          <button
            type="button"
            onClick={() => onChange(liste.filter((_, j) => j !== i))}
            className="lien-brassard"
            aria-label={`Retirer l’équipement ${i + 1}`}
          >
            Retirer
          </button>
        </div>
      ))}
      {liste.length < EQUIPEMENTS_MAX && (
        <button
          type="button"
          onClick={() => onChange([...liste, { nom: '', prix: '' }])}
          className="lien-brassard self-start"
        >
          + Ajouter un équipement
        </button>
      )}
      {erreur && <p className="text-sm font-medium text-alerte">{erreur}</p>}
    </fieldset>
  )
}

function ChoixFichier({
  libelle,
  ...reste
}: { libelle: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className' | 'id'>) {
  const id = useId()
  return (
    <div>
      <input id={id} type="file" className="peer sr-only" {...reste} />
      <label
        htmlFor={id}
        className="inline-flex min-h-12 cursor-pointer items-center rounded-[3px] border border-sauge/45 px-5 font-semibold text-papier peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-papier peer-disabled:cursor-not-allowed peer-disabled:opacity-50 hover:border-papier"
      >
        {libelle}
      </label>
    </div>
  )
}
