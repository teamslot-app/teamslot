import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { Link } from "react-router-dom";

export type PointCarte = {
  id: string;
  lat: number;
  lon: number;
  titre: string;
  detail: string;
  lien?: { vers: string; texte: string };
};

type Props = {
  centre: { lat: number; lon: number };
  rayon: number;
  points: PointCarte[];
  /** Clic sur la carte : nouveau centre de recherche. */
  onChoisir: (lat: number, lon: number) => void;
};

// Couleurs du thème (jetons de theme.css), lues au rendu : Leaflet dessine en SVG, où var() n'est pas permis.
function jeton(nom: string, repli: string) {
  const valeur = getComputedStyle(document.documentElement)
    .getPropertyValue(nom)
    .trim();
  return valeur || repli;
}

/** Zoom qui fait tenir le cercle de recherche dans la carte. */
function zoomPour(rayon: number) {
  if (rayon <= 1000) return 15;
  if (rayon <= 2000) return 14;
  if (rayon <= 5000) return 13;
  if (rayon <= 10000) return 12;
  return 11;
}

function Recentrer({ centre, rayon }: Pick<Props, "centre" | "rayon">) {
  const carte = useMap();
  useEffect(() => {
    carte.setView([centre.lat, centre.lon], zoomPour(rayon));
  }, [carte, centre.lat, centre.lon, rayon]);
  return null;
}

function Clic({ onChoisir }: Pick<Props, "onChoisir">) {
  useMapEvents({ click: (e) => onChoisir(e.latlng.lat, e.latlng.lng) });
  return null;
}

/**
 * Carte des terrains (Leaflet + fond OpenStreetMap) : le cercle montre la zone cherchée, chaque point un terrain ou
 * un match ouvert. Un clic choisit un nouveau centre. Seules des positions publiques (terrains) sont affichées ;
 * la position du joueur n'est envoyée qu'arrondie, comme pour la recherche.
 * Les tuiles passent par /tuiles/ (nginx, ou le proxy de Vite) : même origine, la CSP reste « 'self' » et
 * OpenStreetMap ne voit jamais l'adresse IP ni la zone consultée par le joueur.
 */
export default function CarteTerrains({
  centre,
  rayon,
  points,
  onChoisir,
}: Props) {
  const citron = jeton("--color-citron", "yellowgreen");
  const papier = jeton("--color-papier", "white");
  const encre = jeton("--color-encre", "black");
  return (
    <div className="overflow-hidden border border-sauge/20">
      <MapContainer
        center={[centre.lat, centre.lon]}
        zoom={zoomPour(rayon)}
        scrollWheelZoom={false}
        className="h-80 w-full sm:h-[26rem]"
        aria-label="Carte des terrains"
      >
        <TileLayer
          attribution="&copy; OpenStreetMap"
          url="/tuiles/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <Recentrer centre={centre} rayon={rayon} />
        <Clic onChoisir={onChoisir} />
        <Circle
          center={[centre.lat, centre.lon]}
          radius={rayon}
          pathOptions={{ color: citron, weight: 2, fillOpacity: 0.08 }}
        />
        <CircleMarker
          center={[centre.lat, centre.lon]}
          radius={5}
          pathOptions={{
            color: papier,
            weight: 2,
            fillColor: encre,
            fillOpacity: 1,
          }}
        >
          <Popup>Centre de la recherche</Popup>
        </CircleMarker>
        {points.map((p) => (
          <CircleMarker
            key={p.id}
            center={[p.lat, p.lon]}
            radius={9}
            pathOptions={{
              color: encre,
              weight: 2,
              fillColor: citron,
              fillOpacity: 1,
            }}
          >
            <Popup>
              <strong>{p.titre}</strong>
              <br />
              {p.detail}
              {p.lien && (
                <>
                  <br />
                  <Link to={p.lien.vers}>{p.lien.texte}</Link>
                </>
              )}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
