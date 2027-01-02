import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Equipes from "./Equipes";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const equipe = {
  id: "e1",
  name: "Les Lions",
  createdBy: "moi",
  status: "ACTIVE",
  members: [
    { userId: "moi", role: "CAPTAIN", joinedAt: "2026-12-17T12:00:00Z" },
  ],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Mes équipes", () => {
  it("crée puis retrouve une équipe et invite par surnom", async () => {
    let cree = false;
    const appels: { path: string; body: unknown }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const r = input as Request;
      const u = new URL(r.url);
      const route = r.method + " " + u.pathname;
      if (route === "GET /api/v1/teams") return json(cree ? [equipe] : []);
      if (route === "GET /api/v1/invitations") return json([]);
      if (route === "GET /api/v1/users/me") return json({ id: "moi" });
      if (route === "GET /api/v1/team-stats/e1")
        return json({
          teamId: "e1",
          matchesPlayed: 3,
          wins: 2,
          draws: 0,
          losses: 1,
          goalsFor: 9,
          goalsAgainst: 5,
        });
      if (route === "GET /api/v1/users")
        return json([{ id: "joueur", displayName: "Amir", hasPhoto: false }]);
      if (route === "POST /api/v1/teams") {
        appels.push({ path: u.pathname, body: await r.json() });
        cree = true;
        return json(equipe, 201);
      }
      if (route === "POST /api/v1/teams/e1/invitations") {
        appels.push({ path: u.pathname, body: await r.json() });
        return json({ id: "i1" }, 201);
      }
      return json({}, 500);
    });
    render(<Equipes />);
    const user = userEvent.setup();
    await user.type(
      await screen.findByRole("textbox", { name: "Nom de l’équipe" }),
      "Les Lions",
    );
    await user.click(screen.getByRole("button", { name: "Créer mon équipe" }));
    await screen.findByRole("heading", { name: "Les Lions" });
    const bilan = await screen.findByLabelText("Bilan de l’équipe");
    expect(bilan.textContent).toContain("Victoires2");
    expect(bilan.textContent).toContain("Buts contre5");
    await user.type(
      screen.getByRole("combobox", { name: "Surnom du joueur" }),
      "Ami",
    );
    await user.click(await screen.findByRole("option", { name: "Amir" }));
    await user.click(
      await screen.findByRole("button", { name: "Inviter Amir" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Invitation envoyée.")).toBeTruthy(),
    );
    expect(appels).toEqual([
      { path: "/api/v1/teams", body: { name: "Les Lions" } },
      { path: "/api/v1/teams/e1/invitations", body: { userId: "joueur" } },
    ]);
  });

  it("traite une invitation reçue et ne présente pas les actions de capitaine au simple membre", async () => {
    let accepte = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const r = input as Request;
      const route = r.method + " " + new URL(r.url).pathname;
      if (route === "GET /api/v1/teams")
        return json(
          accepte
            ? [{ ...equipe, members: [{ userId: "moi", role: "MEMBER" }] }]
            : [],
        );
      if (route === "GET /api/v1/invitations")
        return json(
          accepte
            ? []
            : [
                {
                  id: "i1",
                  teamId: "e1",
                  userId: "moi",
                  type: "INVITATION",
                  status: "PENDING",
                },
              ],
        );
      if (route === "GET /api/v1/users/me") return json({ id: "moi" });
      if (route === "GET /api/v1/teams/e1") return json(equipe);
      if (route === "POST /api/v1/invitations/i1/accept") {
        accepte = true;
        return json(equipe);
      }
      return json({}, 500);
    });
    render(<Equipes />);
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Accepter" }));
    await screen.findByText("Membre");
    expect(
      screen.queryByRole("textbox", { name: "Surnom du joueur" }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Accepter" })).toBeNull();
  });
});

const ID = "0b9f6c1e-5a77-4a3e-9d0b-2f1f6a3c9e10";

function serveurEquipes(routes: Record<string, () => Response>) {
  const appels: { route: string; body: unknown }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const r = input as Request;
    const route = r.method + " " + new URL(r.url).pathname;
    if (r.method === "POST")
      appels.push({
        route,
        body: r.headers.get("Content-Type") ? await r.clone().json() : null,
      });
    const defaut: Record<string, () => Response> = {
      "GET /api/v1/teams": () => json([]),
      "GET /api/v1/invitations": () => json([]),
      "GET /api/v1/users/me": () => json({ id: "moi" }),
      "GET /api/v1/matches/challenges": () => json([]),
    };
    return ({ ...defaut, ...routes }[route] ?? (() => json({}, 404)))();
  });
  return appels;
}

describe("Rejoindre une équipe et changer de capitaine", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  const atlas = { ...equipe, id: ID, name: "Atlas FC", city: "Rabat", members: [] };

  it("le lien du capitaine montre l’équipe, la demande ne part qu’au clic", async () => {
    window.history.replaceState(null, "", "/equipes?rejoindre=" + ID);
    const appels = serveurEquipes({
      ["GET /api/v1/teams/" + ID]: () => json(atlas),
      ["POST /api/v1/teams/" + ID + "/join-requests"]: () => json({}, 201),
    });
    render(<Equipes />);
    await screen.findByRole("heading", { name: "Atlas FC" });
    expect(appels).toEqual([]);
    await userEvent.click(
      screen.getByRole("button", { name: "Demander à rejoindre" }),
    );
    expect(await screen.findByText(/Demande envoyée/)).toBeTruthy();
    expect(appels.map((a) => a.route)).toEqual([
      "POST /api/v1/teams/" + ID + "/join-requests",
    ]);
  });

  it("un code mal écrit n’appelle pas le serveur ; un refus est expliqué", async () => {
    serveurEquipes({
      ["GET /api/v1/teams/" + ID]: () => json(atlas),
      ["POST /api/v1/teams/" + ID + "/join-requests"]: () => json({}, 409),
    });
    render(<Equipes />);
    const champ = await screen.findByRole("textbox", {
      name: "Code ou lien de l’équipe",
    });
    await userEvent.type(champ, "atlas");
    await userEvent.click(
      screen.getByRole("button", { name: "Trouver l’équipe" }),
    );
    expect(await screen.findByText(/n’est pas valable/)).toBeTruthy();
    await userEvent.clear(champ);
    await userEvent.type(champ, ID);
    await userEvent.click(
      screen.getByRole("button", { name: "Trouver l’équipe" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Demander à rejoindre" }),
    );
    expect(await screen.findByText(/déjà dans cette équipe/)).toBeTruthy();
  });

  it("le capitaine passe le brassard à un membre, après confirmation", async () => {
    const lions = {
      ...equipe,
      members: [
        ...equipe.members,
        { userId: "amir", role: "MEMBER", joinedAt: "2026-12-17T12:00:00Z" },
      ],
    };
    const appels = serveurEquipes({
      "GET /api/v1/teams": () => json([lions]),
      "GET /api/v1/users": () => json([{ id: "amir", displayName: "Amir", hasPhoto: false }]),
      "POST /api/v1/teams/e1/captain": () => json(lions),
    });
    render(<Equipes />);
    await userEvent.type(
      await screen.findByRole("combobox", { name: "Surnom du joueur" }),
      "Ami",
    );
    await userEvent.click(await screen.findByRole("option", { name: "Amir" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Nommer Amir capitaine" }),
    );
    expect(appels).toEqual([]);
    expect(screen.queryByRole("button", { name: "Inviter Amir" })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmer le nouveau capitaine" }),
    );
    expect(await screen.findByText("Amir est le nouveau capitaine.")).toBeTruthy();
    expect(appels).toEqual([
      { route: "POST /api/v1/teams/e1/captain", body: { userId: "amir" } },
    ]);
  });
});
