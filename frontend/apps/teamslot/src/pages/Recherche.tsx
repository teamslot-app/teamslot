import { lazy, Suspense, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "@teamslot/ui/api";
import { useAuth } from "@teamslot/ui/auth/useAuth";
import Champ, { CLASSE_SAISIE } from "@teamslot/ui/ui/Champ";
import Alerte from "@teamslot/ui/ui/Alerte";
import EnTetePage, { Chiffre } from "@teamslot/ui/ui/EnTetePage";
import Logo from "@teamslot/ui/ui/Logo";
import FondVivant from "@teamslot/ui/ui/FondVivant";
import { formatHeure, formatJour } from "../format";
import type { SearchComponents } from "@teamslot/shared";
import type { PointCarte } from "../recherche/CarteTerrains";

// Leaflet (~150 ko) n'est chargé que sur cette page.
const CarteTerrains = lazy(() => import("../recherche/CarteTerrains"));

type Mode = "terrains" | "matchs";
type Terrain = SearchComponents["schemas"]["VenueResult"];
type Match = SearchComponents["schemas"]["OpenMatchResult"];
type Params = {
  lat: number;
  lon: number;
  radius: number;
  page: number;
  size: number;
};
type Recherche = { mode: Mode; params: Params; date?: string };
type Resultats =
  | {
      mode: "terrains";
      content: Terrain[];
      totalElements: number;
      page: number;
      size: number;
    }
  | {
      mode: "matchs";
      content: Match[];
      totalElements: number;
      page: number;
      size: number;
    };

const VILLES = [
  { nom: "Marrakech", lat: 31.63, lon: -8.008 },
  { nom: "Casablanca", lat: 33.573, lon: -7.59 },
  { nom: "Rabat", lat: 34.02, lon: -6.841 },
  { nom: "Agadir", lat: 30.427, lon: -9.598 },
  { nom: "Fès", lat: 34.033, lon: -5.0 },
  { nom: "Tanger", lat: 35.759, lon: -5.834 },
  { nom: "Meknès", lat: 33.895, lon: -5.555 },
  { nom: "Oujda", lat: 34.681, lon: -1.908 },
  { nom: "Kénitra", lat: 34.261, lon: -6.58 },
  { nom: "Tétouan", lat: 35.578, lon: -5.368 },
  { nom: "El Jadida", lat: 33.231, lon: -8.5 },
  { nom: "Laâyoune", lat: 27.125, lon: -13.162 },
];
const arrondir = (n: number) => Math.round(n * 1000) / 1000;
const distance = (metres: number) =>
  metres < 1000
    ? metres + " m"
    : (metres / 1000).toLocaleString("fr-MA", { maximumFractionDigits: 1 }) +
      " km";

export default function Recherche() {
  const { estConnecte } = useAuth();
  const [mode, setMode] = useState<Mode>("terrains");
  const [ville, setVille] = useState(VILLES[0].nom);
  const [lat, setLat] = useState(String(VILLES[0].lat));
  const [lon, setLon] = useState(String(VILLES[0].lon));
  const [radius, setRadius] = useState("5000");
  const [date, setDate] = useState("");
  const [resultats, setResultats] = useState<Resultats | null>(null);
  const [dernier, setDernier] = useState<Recherche | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [demande, setDemande] = useState<Record<string, string>>({});
  const [envoi, setEnvoi] = useState<string | null>(null);

  async function chercher(recherche: Recherche) {
    setOccupe(true);
    setErreur("");
    try {
      const { params } = recherche;
      if (recherche.mode === "terrains") {
        const { data, response } = await api.search.GET(
          "/api/v1/search/venues",
          { params: { query: params } },
        );
        if (!data) {
          setErreur(
            response.status === 429
              ? "Trop de recherches, attends une minute."
              : "Recherche impossible. Vérifie les critères.",
          );
          return;
        }
        setResultats({ mode: "terrains", ...data });
      } else {
        const { data, response } = await api.search.GET(
          "/api/v1/search/matches/open",
          {
            params: {
              query: {
                ...params,
                ...(recherche.date ? { date: recherche.date } : {}),
              },
            },
          },
        );
        if (!data) {
          setErreur(
            response.status === 429
              ? "Trop de recherches, attends une minute."
              : "Recherche impossible. Vérifie les critères.",
          );
          return;
        }
        setResultats({ mode: "matchs", ...data });
      }
      setDernier(recherche);
    } catch {
      setErreur("Le service de recherche n’est pas joignable.");
    } finally {
      setOccupe(false);
    }
  }

  function soumettre(e: FormEvent) {
    e.preventDefault();
    const x = Number(lat),
      y = Number(lon);
    if (
      !lat.trim() ||
      !lon.trim() ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      Math.abs(x) > 90 ||
      Math.abs(y) > 180
    ) {
      setErreur("Saisis une position valide.");
      return;
    }
    lancer(x, y);
  }

  function lancer(x: number, y: number) {
    setResultats(null);
    void chercher({
      mode,
      date: date || undefined,
      params: {
        lat: arrondir(x),
        lon: arrondir(y),
        radius: Number(radius),
        page: 0,
        size: 12,
      },
    });
  }

  /** Clic sur la carte ou « Ma position » : nouveau centre, arrondi, et recherche aussitôt. */
  function choisirPosition(x: number, y: number) {
    setLat(String(arrondir(x)));
    setLon(String(arrondir(y)));
    setVille("");
    setErreur("");
    lancer(x, y);
  }

  function maPosition() {
    if (!navigator.geolocation) {
      setErreur(
        "Ton navigateur ne donne pas ta position. Choisis une ville ou clique sur la carte.",
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => choisirPosition(p.coords.latitude, p.coords.longitude),
      () =>
        setErreur(
          "Position refusée. Choisis une ville ou clique sur la carte.",
        ),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  const centre = { lat: Number(lat), lon: Number(lon) };
  const centreValide =
    lat.trim() !== "" &&
    lon.trim() !== "" &&
    Number.isFinite(centre.lat) &&
    Number.isFinite(centre.lon) &&
    Math.abs(centre.lat) <= 90 &&
    Math.abs(centre.lon) <= 180;
  const points: PointCarte[] =
    resultats?.mode === "terrains"
      ? resultats.content.map((t) => ({
          id: t.venueId,
          lat: t.latitude,
          lon: t.longitude,
          titre: t.name,
          detail: `${distance(t.distanceMeters)} · ${(t.pricePerHour.amount / 100).toLocaleString("fr-MA")} ${t.pricePerHour.currency}/h`,
          lien: { vers: "/terrains/" + t.venueId, texte: "Voir les créneaux" },
        }))
      : resultats?.mode === "matchs"
        ? resultats.content.map((m) => ({
            id: m.matchId,
            lat: m.latitude,
            lon: m.longitude,
            titre: m.venueName,
            detail: `${formatJour(m.startsAt)} · ${formatHeure(m.startsAt)} · ${m.openSpots} place(s)`,
          }))
        : [];
  const pointsPlacables = points.filter(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon),
  );

  function selectionner(nom: string) {
    setVille(nom);
    const position = VILLES.find((v) => v.nom === nom);
    if (position) {
      setLat(String(position.lat));
      setLon(String(position.lon));
    }
  }

  async function rejoindre(match: string) {
    setEnvoi(match);
    try {
      const { response } = await api.match.POST("/api/v1/matches/{id}/join", {
        params: { path: { id: match } },
      });
      const message = response.ok
        ? "Demande envoyée"
        : response.status === 409
          ? "Place indisponible ou demande déjà envoyée"
          : "Impossible de rejoindre pour le moment";
      setDemande((anciens) => ({ ...anciens, [match]: message }));
    } catch {
      setDemande((anciens) => ({
        ...anciens,
        [match]: "Connexion impossible, réessaie.",
      }));
    } finally {
      setEnvoi(null);
    }
  }

  return (
    <div className="relative isolate min-h-svh">
      <FondVivant />
      <header className="border-b border-sauge/15 bg-nuit/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Logo />
          <Link
            className="lien-secondaire"
            to={estConnecte ? "/mes-matchs" : "/connexion"}
          >
            {estConnecte ? "Mes matchs" : "Se connecter"}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <EnTetePage
          surtitre="À proximité"
          titre="Trouve ton terrain"
          accroche="Cherche un terrain ou une place disponible dans un match, autour de la position que tu choisis."
          chiffres={
            resultats && (
              <Chiffre
                valeur={String(resultats.totalElements)}
                legende="résultats"
              />
            )
          }
        />
        <div className="mt-10 grid gap-8 lg:grid-cols-[19rem_1fr]">
          <form
            onSubmit={soumettre}
            className="h-fit space-y-5 border border-sauge/20 bg-nuit-claire/80 p-5 sm:p-6"
          >
            <div className="flex gap-2" aria-label="Type de recherche">
              <button
                type="button"
                aria-pressed={mode === "terrains"}
                onClick={() => setMode("terrains")}
                className={
                  mode === "terrains"
                    ? "bouton-principal flex-1"
                    : "bouton-contour flex-1"
                }
              >
                Terrains
              </button>
              <button
                type="button"
                aria-pressed={mode === "matchs"}
                onClick={() => setMode("matchs")}
                className={
                  mode === "matchs"
                    ? "bouton-principal flex-1"
                    : "bouton-contour flex-1"
                }
              >
                Matchs
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <label
                htmlFor="ville-recherche"
                className="font-semibold text-papier"
              >
                Ville
              </label>
              <select
                id="ville-recherche"
                className={CLASSE_SAISIE + " border-sauge/35"}
                value={ville}
                onChange={(e) => selectionner(e.target.value)}
              >
                {VILLES.map((v) => (
                  <option key={v.nom} value={v.nom}>
                    {v.nom}
                  </option>
                ))}
                <option value="">Position personnalisée</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Champ
                libelle="Latitude"
                type="number"
                min={-90}
                max={90}
                step="any"
                value={lat}
                onChange={(e) => {
                  setLat(e.target.value);
                  setVille("");
                }}
                required
              />
              <Champ
                libelle="Longitude"
                type="number"
                min={-180}
                max={180}
                step="any"
                value={lon}
                onChange={(e) => {
                  setLon(e.target.value);
                  setVille("");
                }}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <label
                htmlFor="rayon-recherche"
                className="font-semibold text-papier"
              >
                Rayon
              </label>
              <select
                id="rayon-recherche"
                className={CLASSE_SAISIE + " border-sauge/35"}
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
              >
                {[1000, 2000, 5000, 10000, 20000].map((r) => (
                  <option key={r} value={r}>
                    {r / 1000} km
                  </option>
                ))}
              </select>
            </div>
            {mode === "matchs" && (
              <Champ
                libelle="Date (facultative)"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aide="Sans date, les sept prochains jours."
              />
            )}
            <button
              type="button"
              className="bouton-contour w-full"
              onClick={maPosition}
            >
              Autour de moi
            </button>
            <p className="text-xs text-sauge">
              Les coordonnées sont arrondies avant la recherche. Elles ne sont
              pas enregistrées dans ton navigateur.
            </p>
            <button
              type="submit"
              disabled={occupe}
              className="bouton-principal w-full"
            >
              {occupe ? "Recherche…" : "Rechercher"}
            </button>
          </form>
          <section aria-live="polite" className="min-w-0 space-y-4">
            {centreValide && (
              <Suspense
                fallback={
                  <div className="h-80 border border-sauge/20 sm:h-[26rem]" />
                }
              >
                <CarteTerrains
                  centre={centre}
                  rayon={Number(radius)}
                  points={pointsPlacables}
                  onChoisir={choisirPosition}
                />
              </Suspense>
            )}
            <p className="text-xs text-sauge">
              Clique sur la carte pour chercher autour de ce point. Fond de
              carte © OpenStreetMap.
            </p>
            {erreur && <Alerte>{erreur}</Alerte>}
            {!resultats && !occupe && !erreur && (
              <p className="text-sauge">
                Choisis ta zone pour découvrir les options autour de toi.
              </p>
            )}
            {occupe && (
              <p role="status" className="text-sauge">
                Chargement…
              </p>
            )}
            {resultats?.content.length === 0 && (
              <p className="text-sauge">
                Aucun résultat dans cette zone. Essaie un rayon plus grand.
              </p>
            )}
            {resultats?.mode === "terrains" &&
              resultats.content.map((t) => (
                <article
                  key={t.venueId}
                  className="flex flex-wrap items-center justify-between gap-4 border border-sauge/20 bg-nuit-claire/80 p-5"
                >
                  <div>
                    <h2 className="font-titre text-xl font-bold text-papier">
                      {t.name}
                    </h2>
                    <p className="text-sauge">
                      {distance(t.distanceMeters)} ·{" "}
                      {(t.pricePerHour.amount / 100).toLocaleString("fr-MA")}{" "}
                      {t.pricePerHour.currency}/h
                    </p>
                    {t.acceptsOnSitePayment && (
                      <p className="text-sm text-citron">
                        Paiement sur place possible
                      </p>
                    )}
                  </div>
                  <Link
                    to={"/terrains/" + t.venueId}
                    className="bouton-contour"
                  >
                    Voir les créneaux
                  </Link>
                </article>
              ))}
            {resultats?.mode === "matchs" &&
              resultats.content.map((m) => (
                <article
                  key={m.matchId}
                  className="flex flex-wrap items-center justify-between gap-4 border border-sauge/20 bg-nuit-claire/80 p-5"
                >
                  <div>
                    <h2 className="font-titre text-xl font-bold text-papier">
                      {m.venueName}
                    </h2>
                    <p className="text-sauge">
                      {formatJour(m.startsAt)} · {formatHeure(m.startsAt)} ·{" "}
                      {distance(m.distanceMeters)}
                    </p>
                    <p className="text-citron">
                      {m.openSpots} place(s) ouverte(s) · {m.maxPlayers} joueurs
                      maximum
                    </p>
                    {demande[m.matchId] && (
                      <p role="status" className="mt-2 text-papier">
                        {demande[m.matchId]}
                      </p>
                    )}
                  </div>
                  {estConnecte ? (
                    <button
                      type="button"
                      className="bouton-contour"
                      disabled={
                        envoi !== null ||
                        demande[m.matchId] === "Demande envoyée"
                      }
                      onClick={() => void rejoindre(m.matchId)}
                    >
                      Demander une place
                    </button>
                  ) : (
                    <Link to="/connexion" className="bouton-contour">
                      Se connecter pour rejoindre
                    </Link>
                  )}
                </article>
              ))}
            {resultats &&
              dernier &&
              resultats.totalElements > resultats.size && (
                <nav
                  aria-label="Pagination"
                  className="flex items-center justify-between gap-3 pt-5"
                >
                  <button
                    type="button"
                    className="lien-secondaire"
                    disabled={occupe || resultats.page === 0}
                    onClick={() =>
                      void chercher({
                        ...dernier,
                        params: { ...dernier.params, page: resultats.page - 1 },
                      })
                    }
                  >
                    ← Précédent
                  </button>
                  <span className="text-sauge">Page {resultats.page + 1}</span>
                  <button
                    type="button"
                    className="lien-secondaire"
                    disabled={
                      occupe ||
                      (resultats.page + 1) * resultats.size >=
                        resultats.totalElements
                    }
                    onClick={() =>
                      void chercher({
                        ...dernier,
                        params: { ...dernier.params, page: resultats.page + 1 },
                      })
                    }
                  >
                    Suivant →
                  </button>
                </nav>
              )}
          </section>
        </div>
      </main>
    </div>
  );
}
