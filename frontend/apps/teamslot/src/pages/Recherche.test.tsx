import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "@teamslot/ui/auth/useAuth";
import Recherche from "./Recherche";
import type { PointCarte } from "../recherche/CarteTerrains";

// Leaflet a besoin d'un vrai navigateur : la carte est remplacée par un double qui expose ses points et le clic.
vi.mock("../recherche/CarteTerrains", () => ({
  default: ({
    centre,
    rayon,
    points,
    onChoisir,
  }: {
    centre: { lat: number; lon: number };
    rayon: number;
    points: PointCarte[];
    onChoisir: (lat: number, lon: number) => void;
  }) => (
    <div aria-label="Carte des terrains">
      <p>
        Centre {centre.lat},{centre.lon} rayon {rayon}
      </p>
      <ul>
        {points.map((p) => (
          <li key={p.id}>
            Point {p.titre} ({p.lat},{p.lon})
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onChoisir(31.64567, -7.99912)}>
        Cliquer sur la carte
      </button>
    </div>
  ),
}));

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function rendre(estConnecte = false) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider
        value={{
          estConnecte,
          role: estConnecte ? "PLAYER" : null,
          seConnecter: vi.fn(),
          sInscrire: vi.fn(),
          seDeconnecter: vi.fn(),
        }}
      >
        <Recherche />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Recherche à proximité", () => {
  it("arrondit la position et affiche le terrain sans compte", async () => {
    const requetes: URL[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = new URL((input as Request).url);
      requetes.push(url);
      return json({
        page: 0,
        size: 12,
        totalElements: 1,
        content: [
          {
            venueId: "t1",
            name: "Terrain Atlas",
            latitude: 31.631,
            longitude: -8.009,
            distanceMeters: 153,
            pricePerHour: { amount: 15000, currency: "MAD" },
            acceptsOnSitePayment: true,
          },
        ],
      });
    });
    rendre();
    const user = userEvent.setup();
    const lat = screen.getByRole("spinbutton", { name: "Latitude" });
    await user.clear(lat);
    await user.type(lat, "31.63049");
    await user.click(screen.getByRole("button", { name: "Rechercher" }));
    await screen.findByRole("heading", { name: "Terrain Atlas" });
    expect(requetes[0].pathname).toBe("/api/v1/search/venues");
    expect(requetes[0].searchParams.get("lat")).toBe("31.63");
    expect(
      screen
        .getByRole("link", { name: "Voir les créneaux" })
        .getAttribute("href"),
    ).toBe("/terrains/t1");
  });

  it("connecté : le menu complet, pour revenir aux autres pages ; sans compte : « Se connecter »", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      json({ items: [] }),
    );
    rendre(true);
    expect(
      screen.getByRole("navigation", { name: "Navigation principale" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Terrains" }).getAttribute("href"),
    ).toBe("/terrains");
    expect(screen.getByRole("link", { name: "Profil" })).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Trouve ton terrain" }),
    ).toBeTruthy();
    cleanup();

    rendre();
    expect(screen.queryByRole("link", { name: "Profil" })).toBeNull();
    expect(screen.getByRole("link", { name: "Se connecter" })).toBeTruthy();
  });

  it("permet de demander une place depuis un résultat public", async () => {
    const appels: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const r = input as Request;
      const url = new URL(r.url);
      // Connecté, le menu lit aussi les notifications : hors du sujet de ce test.
      if (url.pathname === "/api/v1/notifications") return json({ items: [] });
      appels.push(r.method + " " + url.pathname);
      if (r.method === "POST") return json({}, 201);
      return json({
        page: 0,
        size: 12,
        totalElements: 1,
        content: [
          {
            matchId: "m1",
            venueId: "t1",
            venueName: "Terrain Atlas",
            latitude: 31.631,
            longitude: -8.009,
            startsAt: "2026-12-18T18:00:00Z",
            openSpots: 3,
            maxPlayers: 10,
            distanceMeters: 520,
          },
        ],
      });
    });
    rendre(true);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Matchs" }));
    await user.click(screen.getByRole("button", { name: "Rechercher" }));
    await user.click(
      await screen.findByRole("button", { name: "Demander une place" }),
    );
    await screen.findByText("Demande envoyée");
    expect(appels).toEqual([
      "GET /api/v1/search/matches/open",
      "POST /api/v1/matches/m1/join",
    ]);
  });

  it("affiche les terrains sur la carte et cherche autour du point cliqué", async () => {
    const requetes: URL[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      requetes.push(new URL((input as Request).url));
      return json({
        page: 0,
        size: 12,
        totalElements: 1,
        content: [
          {
            venueId: "t1",
            name: "Terrain Atlas",
            latitude: 31.646,
            longitude: -7.999,
            distanceMeters: 40,
            pricePerHour: { amount: 15000, currency: "MAD" },
            acceptsOnSitePayment: false,
          },
        ],
      });
    });
    rendre();
    const user = userEvent.setup();
    expect(
      await screen.findByText("Centre 31.63,-8.008 rayon 5000"),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Cliquer sur la carte" }),
    );
    expect(
      await screen.findByText("Point Terrain Atlas (31.646,-7.999)"),
    ).toBeTruthy();
    expect(requetes[0].searchParams.get("lat")).toBe("31.646");
    expect(requetes[0].searchParams.get("lon")).toBe("-7.999");
    expect(
      (screen.getByRole("spinbutton", { name: "Latitude" }) as HTMLInputElement)
        .value,
    ).toBe("31.646");
    expect(
      (screen.getByRole("combobox", { name: "Ville" }) as HTMLSelectElement)
        .value,
    ).toBe("");
  });

  it("« Autour de moi » utilise la position du navigateur, arrondie", async () => {
    const requetes: URL[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      requetes.push(new URL((input as Request).url));
      return json({ page: 0, size: 12, totalElements: 0, content: [] });
    });
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (
          ok: (p: { coords: { latitude: number; longitude: number } }) => void,
        ) => ok({ coords: { latitude: 33.5731234, longitude: -7.5898765 } }),
      },
    });
    rendre();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Autour de moi" }));
    await screen.findByText(/Aucun résultat/);
    expect(requetes[0].searchParams.get("lat")).toBe("33.573");
    expect(requetes[0].searchParams.get("lon")).toBe("-7.59");
  });
});
