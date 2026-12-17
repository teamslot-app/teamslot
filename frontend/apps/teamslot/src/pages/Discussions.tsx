import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "@teamslot/ui/api";
import Alerte from "@teamslot/ui/ui/Alerte";
import EnTetePage from "@teamslot/ui/ui/EnTetePage";
import { CLASSE_SAISIE } from "@teamslot/ui/ui/Champ";
import { formatHeure, formatJour } from "../format";
import { trouverTerrain } from "../terrains/donnees";
import { useDiscussion } from "../matchs/useDiscussion";
import type { MessagingComponents } from "@teamslot/shared";

type Conversation = MessagingComponents["schemas"]["Conversation"];
type Apercu = Conversation & { titre: string; date: string };

async function enrichir(conversation: Conversation): Promise<Apercu> {
  let titre = "Match";
  let date = conversation.lastActivityAt;
  try {
    const { data } = await api.match.GET("/api/v1/matches/{id}", {
      params: { path: { id: conversation.matchId } },
    });
    if (data) {
      date = data.startsAt ?? date;
      const terrain = data.venueId ? await trouverTerrain(data.venueId) : null;
      if (terrain && terrain !== "inconnu") titre = terrain.name;
    }
  } catch {
    /* Le chat reste accessible même si le nom du terrain est indisponible. */
  }
  return { ...conversation, titre, date };
}

export function Conversations() {
  const [liste, setListe] = useState<Apercu[] | null>();
  const [cursor, setCursor] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let annule = false;
    const abort = new AbortController();
    api.messaging
      .GET("/api/v1/conversations", {
        params: { query: { limit: 20 } },
        signal: abort.signal,
      })
      .then(async ({ data }) => {
        if (!data) throw new Error();
        const items = await Promise.all(data.items.map(enrichir));
        if (!annule) {
          setListe(items);
          setCursor(data.nextCursor ?? null);
        }
      })
      .catch(() => {
        if (!annule) setListe(null);
      });
    return () => {
      annule = true;
      abort.abort();
    };
  }, [essai]);

  async function suivant() {
    if (!cursor || occupe) return;
    setOccupe(true);
    setErreur(false);
    try {
      const { data } = await api.messaging.GET("/api/v1/conversations", {
        params: { query: { cursor, limit: 20 } },
      });
      if (!data) {
        setErreur(true);
        return;
      }
      const items = await Promise.all(data.items.map(enrichir));
      setListe((anciens) => [
        ...(anciens ?? []),
        ...items.filter(
          (item) => !anciens?.some((a) => a.matchId === item.matchId),
        ),
      ]);
      setCursor(data.nextCursor ?? null);
    } catch {
      setErreur(true);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Sur le terrain, ensemble"
        titre="Discussions"
        accroche="Retrouve les joueurs de tes matchs et organise votre prochain rendez-vous."
      />
      <div className="mt-10">
        {liste === undefined && (
          <p role="status" className="text-sauge">
            Chargement des discussions…
          </p>
        )}
        {liste === null && (
          <>
            <Alerte>Impossible de charger tes discussions.</Alerte>
            <button
              type="button"
              className="lien-secondaire"
              onClick={() => {
                setListe(undefined);
                setEssai((n) => n + 1);
              }}
            >
              Réessayer
            </button>
          </>
        )}
        {liste?.length === 0 && (
          <div className="space-y-4">
            <p className="text-sauge">
              Tes discussions apparaîtront après la création ou l’adhésion à un
              match.
            </p>
            <Link to="/mes-matchs" className="bouton-principal">
              Mes matchs
            </Link>
          </div>
        )}
        {liste && liste.length > 0 && (
          <ul className="divide-y divide-sauge/20 border-y border-sauge/20">
            {liste.map((c) => (
              <li key={c.matchId}>
                <Link
                  to={"/discussions/" + c.matchId}
                  className="flex min-h-24 items-center gap-4 py-4 hover:bg-nuit-claire/50"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-14 shrink-0 items-center justify-center rounded-full border border-citron/50 font-titre text-xl font-extrabold text-citron"
                  >
                    {c.titre.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-titre text-lg font-bold text-papier">
                      {c.titre} · {formatJour(c.date)}
                    </span>
                    <span className="block truncate text-sauge">
                      {c.lastMessage?.contentPreview ??
                        "Commence la discussion"}
                    </span>
                  </span>
                  {c.unreadCount > 0 && (
                    <span
                      className="rounded-full bg-citron px-2 py-1 text-sm font-bold text-encre"
                      aria-label={c.unreadCount + " messages non lus"}
                    >
                      {c.unreadCount}
                    </span>
                  )}
                  <span aria-hidden="true" className="text-citron">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {erreur && (
          <Alerte>Impossible de charger les discussions suivantes.</Alerte>
        )}
        {cursor && (
          <button
            type="button"
            disabled={occupe}
            className="mt-5 lien-secondaire"
            onClick={() => void suivant()}
          >
            Voir plus de discussions
          </button>
        )}
      </div>
    </main>
  );
}

export function Discussion() {
  const { matchId = "" } = useParams();
  return <DiscussionCompte key={matchId} matchId={matchId} />;
}

function DiscussionCompte({ matchId }: { matchId: string }) {
  const [me, setMe] = useState<string | null>();
  useEffect(() => {
    let annule = false;
    api.identity
      .GET("/api/v1/users/me")
      .then(({ data }) => {
        if (!annule) setMe(data?.id ?? null);
      })
      .catch(() => {
        if (!annule) setMe(null);
      });
    return () => {
      annule = true;
    };
  }, []);
  if (!me)
    return (
      <main className="mx-auto max-w-5xl px-5 py-12">
        <Link to="/discussions" className="lien-secondaire">
          ← Discussions
        </Link>
        {me === null ? (
          <Alerte>Impossible de charger ton compte.</Alerte>
        ) : (
          <p role="status" className="text-sauge">
            Chargement…
          </p>
        )}
      </main>
    );
  return <Fil matchId={matchId} me={me} />;
}

function Fil({ matchId, me }: { matchId: string; me: string }) {
  const chat = useDiscussion(matchId, me);
  const [texte, setTexte] = useState("");
  const [tentative, setTentative] = useState<{
    id: string;
    content: string;
  } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [titre, setTitre] = useState("Discussion du match");

  useEffect(() => {
    let annule = false;
    api.match
      .GET("/api/v1/matches/{id}", { params: { path: { id: matchId } } })
      .then(async ({ data }) => {
        if (!data) return;
        const terrain = data.venueId
          ? await trouverTerrain(data.venueId)
          : null;
        if (!annule && terrain && terrain !== "inconnu")
          setTitre(
            terrain.name +
              (data.startsAt ? " · " + formatJour(data.startsAt) : ""),
          );
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, [matchId]);

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const content = texte.trim();
    if (envoi || !content || content.length > 2000) return;
    const message =
      tentative?.content === content
        ? tentative
        : { id: crypto.randomUUID(), content };
    setTentative(message);
    setEnvoi(true);
    setErreur("");
    try {
      const { data, response } = await api.messaging.POST(
        "/api/v1/matches/{matchId}/messages",
        {
          params: { path: { matchId } },
          body: { clientMessageId: message.id, content },
        },
      );
      if (!data) {
        setErreur(
          response.status === 429
            ? "Trop de messages, attends quelques secondes avant de renvoyer."
            : response.status === 403
              ? "Le chat est réservé aux participants."
              : "Envoi impossible. Tu peux réessayer sans créer de doublon.",
        );
        return;
      }
      chat.ajouterMessage(data);
      setTexte("");
      setTentative(null);
    } catch {
      setErreur(
        "Connexion interrompue. Réessaie pour renvoyer le même message.",
      );
    } finally {
      setEnvoi(false);
    }
  }

  const participants = [
    ...new Set(
      chat.messages.filter((m) => m.senderId !== me).map((m) => m.senderId),
    ),
  ];
  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-12">
      <Link to="/discussions" className="lien-secondaire mb-5">
        ← Discussions
      </Link>
      <EnTetePage
        titre={titre}
        surtitre="Discussion privée"
        accroche="Les messages restent entre les comptes qui participent à ce match."
      />
      {chat.etat === "chargement" && (
        <p role="status" className="mt-8 text-sauge">
          Chargement des messages…
        </p>
      )}
      {chat.etat === "refuse" && (
        <Alerte>Cette discussion n’est pas disponible pour ton compte.</Alerte>
      )}
      {chat.etat === "erreur" && (
        <>
          <Alerte>Impossible de charger les messages.</Alerte>
          <button
            type="button"
            onClick={chat.actualiser}
            className="lien-secondaire"
          >
            Réessayer
          </button>
        </>
      )}
      {chat.etat === "pret" && (
        <section className="mt-8 border border-sauge/20 bg-nuit-claire/80">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-sauge/20 p-4 sm:p-6">
            <p className="font-semibold text-papier">
              {chat.enDirect ? "En direct" : "Actualisation automatique"}
            </p>
            <Link to={"/matchs/" + matchId} className="lien-secondaire">
              Voir le match
            </Link>
          </header>
          <div className="space-y-4 p-4 sm:p-6">
            {chat.older && (
              <button
                type="button"
                className="lien-secondaire"
                disabled={chat.historique}
                onClick={() => void chat.plusAnciens()}
              >
                Messages précédents
              </button>
            )}
            {chat.erreurHistorique && <Alerte>{chat.erreurHistorique}</Alerte>}
            {chat.messages.length === 0 && (
              <p className="text-center text-sauge">
                Aucun message pour l’instant. Lance la discussion !
              </p>
            )}
            <ol
              className="space-y-4"
              aria-label="Messages du match"
              aria-live="polite"
            >
              {chat.messages.map((m, index) => (
                <li
                  key={m.id}
                  className={
                    "flex " +
                    (m.senderId === me ? "justify-end" : "justify-start")
                  }
                >
                  <div
                    className={
                      "max-w-[85%] rounded-2xl px-4 py-3 " +
                      (m.senderId === me
                        ? "bg-citron text-encre"
                        : "border border-sauge/25 bg-nuit text-papier")
                    }
                  >
                    <p className="text-xs font-bold">
                      {m.senderId === me
                        ? "Toi"
                        : "Joueur " + (participants.indexOf(m.senderId) + 1)}
                    </p>
                    <p className="whitespace-pre-wrap break-words">
                      {m.content}
                    </p>
                    <p className="mt-1 text-right text-xs opacity-70">
                      {formatHeure(m.sentAt)}
                      {m.senderId === me &&
                        Object.values(chat.lectures).some(
                          (id) =>
                            chat.messages.findIndex((item) => item.id === id) >=
                            index,
                        ) && <span> · Lu</span>}
                    </p>
                  </div>
                </li>
              ))}
              {envoi && tentative && (
                <li className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl border border-citron/40 px-4 py-3 text-papier">
                    <p className="break-words">{tentative.content}</p>
                    <p className="text-xs text-sauge">Envoi…</p>
                  </div>
                </li>
              )}
            </ol>
          </div>
          <div className="border-t border-sauge/20 p-4 sm:p-6">
            {chat.typing && (
              <p role="status" className="mb-3 text-sm text-sauge">
                Un joueur écrit…
              </p>
            )}
            {erreur && (
              <div className="mb-3">
                <Alerte>{erreur}</Alerte>
              </div>
            )}
            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={envoyer}
            >
              <div className="flex flex-1 flex-col gap-2">
                <label
                  htmlFor="message-match"
                  className="font-semibold text-papier"
                >
                  Ton message
                </label>
                <textarea
                  id="message-match"
                  rows={2}
                  maxLength={2000}
                  value={texte}
                  disabled={envoi}
                  className={CLASSE_SAISIE + " w-full border-sauge/35 py-3"}
                  onChange={(e) => {
                    setTexte(e.target.value);
                    chat.signaleSaisie();
                  }}
                />
              </div>
              <button
                type="submit"
                className="bouton-principal"
                disabled={envoi || !texte.trim()}
              >
                {envoi ? "Envoi…" : "Envoyer"}
              </button>
            </form>
          </div>
        </section>
      )}
    </main>
  );
}
