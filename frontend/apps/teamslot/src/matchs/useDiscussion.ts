import { useEffect, useRef, useState } from "react";
import { Client } from "@stomp/stompjs";
import { api } from "@teamslot/ui/api";
import { session } from "@teamslot/ui/auth/session";
import type { MessagingComponents } from "@teamslot/shared";

export type Message = MessagingComponents["schemas"]["Message"];
type Event = MessagingComponents["schemas"]["ChatEvent"];

function ajouter(messages: Message[], nouveaux: Message[]) {
  const ids = new Set(messages.map((m) => m.id));
  return [...messages, ...nouveaux.filter((m) => !ids.has(m.id))].sort(
    (a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt),
  );
}

function expire(token: string) {
  try {
    const segment = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(
      atob(segment.padEnd(Math.ceil(segment.length / 4) * 4, "=")),
    ) as { exp?: number };
    return (
      typeof payload.exp === "number" && payload.exp * 1000 <= Date.now() + 5000
    );
  } catch {
    return false;
  }
}

/** HTTP reste la source de vérité. Les notifications STOMP déclenchent le rattrapage par curseur. */
export function useDiscussion(matchId: string, me: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [older, setOlder] = useState<string | null>(null);
  const [etat, setEtat] = useState<"chargement" | "pret" | "refuse" | "erreur">(
    "chargement",
  );
  const [enDirect, setEnDirect] = useState(false);
  const [typing, setTyping] = useState<string | null>(null);
  const [lectures, setLectures] = useState<Record<string, string>>({});
  const client = useRef<Client | null>(null);
  const synchroniser = useRef<() => void>(() => {});
  const lastTyping = useRef(0);
  const active = useRef(false);
  const historiqueEnCours = useRef(false);
  const [historique, setHistorique] = useState(false);
  const [erreurHistorique, setErreurHistorique] = useState("");

  useEffect(() => {
    let annule = false;
    let cursor: string | null = null;
    let dernierLu: string | null = null;
    let dernier: string | null = null;
    let enCours = false;
    let relancer = false;
    let timeoutTyping: ReturnType<typeof setTimeout> | undefined;
    let autorise = false;
    const abort = new AbortController();
    active.current = true;

    async function lire() {
      if (
        annule ||
        document.visibilityState === "hidden" ||
        !dernier ||
        dernierLu === dernier
      )
        return;
      const id = dernier;
      try {
        const { response } = await api.messaging.POST(
          "/api/v1/matches/{matchId}/read",
          {
            params: { path: { matchId } },
            body: { upToMessageId: id },
            signal: abort.signal,
          },
        );
        if (response.ok) dernierLu = id;
      } catch {
        /* Réessayer lors du prochain rattrapage. */
      }
    }

    async function sync() {
      if (annule) return;
      if (enCours) {
        relancer = true;
        return;
      }
      enCours = true;
      try {
        for (let page = 0; page < 10 && !annule; page++) {
          const apres = cursor;
          const { data, response } = await api.messaging.GET(
            "/api/v1/matches/{matchId}/messages",
            {
              params: {
                path: { matchId },
                query: { limit: 50, ...(apres ? { after: apres } : {}) },
              },
              signal: abort.signal,
            },
          );
          if (annule) return;
          if (!data) {
            if (response.status === 403 || response.status === 404) {
              setMessages([]);
              setOlder(null);
              setEtat("refuse");
              autorise = false;
              void client.current?.deactivate();
            } else if (!autorise) setEtat("erreur");
            return;
          }
          const premierChargement = !autorise;
          autorise = true;
          setEtat("pret");
          if (premierChargement || !apres) setOlder(data.olderCursor ?? null);
          setMessages((anciens) => ajouter(anciens, data.items));
          if (data.items.length) dernier = data.items[data.items.length - 1].id;
          cursor = data.newerCursor ?? cursor;
          if (!apres || data.items.length < 50 || cursor === apres) break;
        }
        await lire();
      } catch {
        if (!annule && !autorise) setEtat("erreur");
      } finally {
        enCours = false;
        if (relancer && !annule) {
          relancer = false;
          void sync();
        }
      }
    }

    const ws = new URL("/ws", window.location.origin);
    ws.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const stomp = new Client({
      brokerURL: ws.href,
      reconnectDelay: 5000,
      connectionTimeout: 10000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      beforeConnect: async () => {
        const token = session.accessToken();
        if (token && expire(token) && !(await session.refresh())) {
          session.fermer();
          void stomp.deactivate();
          return;
        }
        const courant = session.accessToken();
        if (!courant || annule) {
          void stomp.deactivate();
          return;
        }
        stomp.connectHeaders = { Authorization: "Bearer " + courant };
      },
      onConnect: () => {
        if (annule) return;
        stomp.subscribe("/topic/matches/" + matchId, (frame) => {
          try {
            const evenement = JSON.parse(frame.body) as Event;
            if (evenement.matchId !== matchId) return;
            if (evenement.type === "MESSAGE") void sync();
            if (
              evenement.type === "READ" &&
              evenement.userId &&
              evenement.upToMessageId &&
              evenement.userId !== me
            ) {
              const userId = evenement.userId;
              const messageId = evenement.upToMessageId;
              setLectures((anciennes) => ({
                ...anciennes,
                [userId]: messageId,
              }));
            }
            if (
              evenement.type === "TYPING" &&
              evenement.userId &&
              evenement.userId !== me
            ) {
              setTyping(evenement.userId);
              clearTimeout(timeoutTyping);
              timeoutTyping = setTimeout(() => setTyping(null), 4000);
            }
          } catch {
            /* Une trame invalide ne modifie pas le chat. */
          }
        });
        setEnDirect(true);
        void sync();
      },
      onWebSocketClose: () => {
        if (!annule) setEnDirect(false);
      },
      onStompError: () => {
        if (!annule) setEnDirect(false);
      },
    });
    client.current = stomp;
    synchroniser.current = () => {
      void sync();
    };
    void sync().then(() => {
      if (!annule && autorise) stomp.activate();
    });
    const interval = setInterval(() => {
      if (document.visibilityState !== "hidden") {
        void sync().then(() => {
          if (!annule && autorise && !stomp.active) stomp.activate();
        });
      }
    }, 10000);
    const visible = () => {
      if (document.visibilityState !== "hidden") void sync();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      annule = true;
      active.current = false;
      abort.abort();
      clearInterval(interval);
      clearTimeout(timeoutTyping);
      document.removeEventListener("visibilitychange", visible);
      synchroniser.current = () => {};
      client.current = null;
      void stomp.deactivate();
    };
  }, [matchId, me]);

  async function plusAnciens() {
    if (!older || historiqueEnCours.current) return;
    historiqueEnCours.current = true;
    setHistorique(true);
    setErreurHistorique("");
    try {
      const { data } = await api.messaging.GET(
        "/api/v1/matches/{matchId}/messages",
        {
          params: { path: { matchId }, query: { before: older, limit: 50 } },
        },
      );
      if (!active.current) return;
      if (!data) {
        setErreurHistorique("Impossible de charger les messages précédents.");
        return;
      }
      setMessages((anciens) => ajouter(data.items, anciens));
      setOlder(data.olderCursor ?? null);
    } catch {
      if (active.current)
        setErreurHistorique("Impossible de charger les messages précédents.");
    } finally {
      historiqueEnCours.current = false;
      if (active.current) setHistorique(false);
    }
  }

  function signaleSaisie() {
    if (!client.current?.connected || Date.now() - lastTyping.current < 3000)
      return;
    lastTyping.current = Date.now();
    client.current.publish({
      destination: "/app/matches/" + matchId + "/typing",
      body: "",
    });
  }

  return {
    messages,
    older,
    etat,
    enDirect,
    typing,
    lectures,
    historique,
    erreurHistorique,
    plusAnciens,
    signaleSaisie,
    actualiser: () => synchroniser.current(),
    ajouterMessage: (message: Message) => {
      if (active.current) setMessages((anciens) => ajouter(anciens, [message]));
      synchroniser.current();
    },
  };
}
