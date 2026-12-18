import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { session } from "@teamslot/ui/auth/session";
import { Conversations, Discussion } from "./Discussions";

const socket = vi.hoisted(() => ({
  frame: undefined as ((frame: { body: string }) => void) | undefined,
  headers: {} as Record<string, string>,
  destination: "",
  publish: vi.fn(),
  stop: vi.fn(),
}));

vi.mock("@stomp/stompjs", () => ({
  Client: class {
    active = false;
    connected = false;
    connectHeaders: Record<string, string> = {};
    private options: {
      beforeConnect: () => Promise<void>;
      onConnect: () => void;
    };
    constructor(options: {
      beforeConnect: () => Promise<void>;
      onConnect: () => void;
    }) {
      this.options = options;
    }
    async activate() {
      this.active = true;
      await this.options.beforeConnect();
      socket.headers = this.connectHeaders;
      this.connected = true;
      this.options.onConnect();
    }
    subscribe(
      destination: string,
      callback: (frame: { body: string }) => void,
    ) {
      socket.destination = destination;
      socket.frame = callback;
    }
    publish = socket.publish;
    deactivate() {
      this.active = false;
      this.connected = false;
      socket.stop();
      return Promise.resolve();
    }
  },
}));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const message = {
  id: "msg1",
  clientMessageId: "client1",
  matchId: "m1",
  senderId: "other",
  content: "<img src=x>",
  sentAt: "2026-12-17T12:34:00Z",
};

afterEach(() => {
  cleanup();
  session.fermer();
  vi.restoreAllMocks();
  socket.frame = undefined;
  socket.headers = {};
  socket.destination = "";
  socket.stop.mockClear();
  socket.publish.mockClear();
});

function afficherDiscussion() {
  session.ouvrir({ accessToken: "header.token.signature", refreshToken: "r" });
  return render(
    <MemoryRouter initialEntries={["/discussions/m1"]}>
      <Routes>
        <Route path="/discussions/:matchId" element={<Discussion />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Chat des matchs", () => {
  it("affiche les conversations et le nombre de non-lus", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path = new URL((input as Request).url).pathname;
      if (path === "/api/v1/conversations")
        return json({
          items: [
            {
              matchId: "m1",
              unreadCount: 2,
              lastActivityAt: message.sentAt,
              lastMessage: {
                senderId: "other",
                contentPreview: "On se retrouve ce soir ?",
                sentAt: message.sentAt,
              },
            },
          ],
        });
      return json({}, 404);
    });
    render(
      <MemoryRouter>
        <Conversations />
      </MemoryRouter>,
    );
    expect(await screen.findByText("On se retrouve ce soir ?")).toBeTruthy();
    expect(screen.getByLabelText("2 messages non lus")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Match/ }).getAttribute("href"),
    ).toBe("/discussions/m1");
  });

  it("charge le texte brut, réessaie un envoi avec le même identifiant et rattrape les messages STOMP", async () => {
    const envois: { clientMessageId: string; content: string }[] = [];
    let envoye: typeof message | undefined;
    let entrant: typeof message | undefined = undefined;
    let lecture = false;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const r = input as Request;
      const u = new URL(r.url);
      if (u.pathname === "/api/v1/users/me") return json({ id: "me" });
      if (u.pathname === "/api/v1/matches/m1") return json({}, 404);
      if (u.pathname.endsWith("/read")) {
        lecture = true;
        return new Response(null, { status: 204 });
      }
      if (u.pathname.endsWith("/messages") && r.method === "POST") {
        const body = (await r.json()) as {
          clientMessageId: string;
          content: string;
        };
        envois.push(body);
        if (envois.length === 1) return json({}, 503);
        envoye = {
          ...message,
          id: "msg2",
          clientMessageId: body.clientMessageId,
          content: body.content,
          senderId: "me",
        };
        return json(envoye, 201);
      }
      if (u.pathname.endsWith("/messages")) {
        const after = u.searchParams.get("after");
        if (!after) return json({ items: [message], newerCursor: "first" });
        if (after === "first" && envoye)
          return json({ items: [envoye], newerCursor: "sent" });
        if (after === "sent" && entrant)
          return json({ items: [entrant], newerCursor: "latest" });
        return json({ items: [] });
      }
      return json({}, 404);
    });
    const { container, unmount } = afficherDiscussion();
    expect(await screen.findByText("<img src=x>")).toBeTruthy();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    await waitFor(() => expect(socket.destination).toBe("/topic/matches/m1"));
    expect(socket.headers.Authorization).toBe("Bearer header.token.signature");
    await waitFor(() => expect(lecture).toBe(true));
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("textbox", { name: "Ton message" }),
      "Salut !",
    );
    expect(socket.publish).toHaveBeenCalledWith({
      destination: "/app/matches/m1/typing",
      body: "",
    });
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    await screen.findByText("Salut !");
    expect(envois).toHaveLength(2);
    expect(envois[0]).toEqual(envois[1]);
    entrant = { ...message, id: "msg3", content: "À tout à l’heure" };
    socket.frame?.({
      body: JSON.stringify({
        type: "MESSAGE",
        matchId: "m1",
        message: entrant,
      }),
    });
    await screen.findByText("À tout à l’heure");
    expect(screen.getAllByText("Salut !")).toHaveLength(1);
    unmount();
    expect(socket.stop).toHaveBeenCalled();
  });

  it("bloque le formulaire lorsque l’API refuse l’accès", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path = new URL((input as Request).url).pathname;
      return path === "/api/v1/users/me" ? json({ id: "me" }) : json({}, 403);
    });
    afficherDiscussion();
    expect(
      await screen.findByText(
        "Cette discussion n’est pas disponible pour ton compte.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Ton message" })).toBeNull();
    expect(socket.destination).toBe("");
  });
});
