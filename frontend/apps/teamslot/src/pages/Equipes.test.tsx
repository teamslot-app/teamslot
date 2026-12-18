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
        return json([{ id: "joueur", displayName: "Amir" }]);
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
      screen.getByRole("textbox", { name: "Surnom du joueur" }),
      "Ami",
    );
    await user.click(screen.getByRole("button", { name: "Rechercher" }));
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
