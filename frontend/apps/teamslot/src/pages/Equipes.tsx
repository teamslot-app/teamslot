import { useEffect, useState, type FormEvent } from "react";
import { api } from "@teamslot/ui/api";
import Alerte from "@teamslot/ui/ui/Alerte";
import Champ from "@teamslot/ui/ui/Champ";
import EnTetePage, { Chiffre } from "@teamslot/ui/ui/EnTetePage";
import type {
  TeamComponents,
  IdentityComponents,
  ReviewComponents,
} from "@teamslot/shared";
import DefisARelever from "../matchs/DefisARelever";
import { lienEquipe } from "../equipes";
import RejoindreEquipe from "./RejoindreEquipe";

type Team = TeamComponents["schemas"]["Team"];
type Invitation = TeamComponents["schemas"]["Invitation"];
type Joueur = IdentityComponents["schemas"]["UserSummary"];
type Donnees = {
  teams: Team[];
  invitations: Invitation[];
  names: Record<string, string>;
  me: string;
};

const roles = {
  CAPTAIN: "Capitaine",
  VICE_CAPTAIN: "Vice-capitaine",
  MEMBER: "Membre",
};

async function charger(): Promise<Donnees> {
  const [teams, invitations, profil] = await Promise.all([
    api.team.GET("/api/v1/teams"),
    api.team.GET("/api/v1/invitations"),
    api.identity.GET("/api/v1/users/me"),
  ]);
  if (!teams.data || !invitations.data || !profil.data)
    throw new Error("Chargement impossible");
  const names: Record<string, string> = Object.fromEntries(
    teams.data.map((e) => [e.id, e.name]),
  );
  await Promise.all(
    [...new Set(invitations.data.map((i) => i.teamId))]
      .filter((id) => !names[id])
      .map(async (id) => {
        const { data } = await api.team.GET("/api/v1/teams/{id}", {
          params: { path: { id } },
        });
        if (data) names[id] = data.name;
      }),
  );
  return {
    teams: teams.data,
    invitations: invitations.data,
    names,
    me: profil.data.id,
  };
}

export default function Equipes() {
  const [donnees, setDonnees] = useState<Donnees | null>();
  const [essai, setEssai] = useState(0);
  const [nom, setNom] = useState("");
  const [ville, setVille] = useState("");
  const [bio, setBio] = useState("");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    let annule = false;
    charger()
      .then((data) => {
        if (!annule) setDonnees(data);
      })
      .catch(() => {
        if (!annule) setDonnees(null);
      });
    return () => {
      annule = true;
    };
  }, [essai]);

  async function agir(
    operation: () => Promise<Response>,
    confirmation: string,
  ) {
    setOccupe(true);
    setErreur("");
    setMessage("");
    try {
      const response = await operation();
      if (!response.ok) {
        setErreur(
          response.status === 403
            ? "Cette action est réservée au joueur autorisé."
            : response.status === 409
              ? "Cette invitation ou équipe a déjà changé. Actualise la liste."
              : "Action impossible pour le moment.",
        );
        return false;
      }
      setMessage(confirmation);
      setEssai((n) => n + 1);
      return true;
    } catch {
      setErreur("Connexion impossible. Réessaie.");
      return false;
    } finally {
      setOccupe(false);
    }
  }

  async function creer(e: FormEvent) {
    e.preventDefault();
    if (nom.trim().length < 2) return;
    const ok = await agir(
      async () =>
        (
          await api.team.POST("/api/v1/teams", {
            body: {
              name: nom.trim(),
              city: ville.trim() || undefined,
              bio: bio.trim() || undefined,
            },
          })
        ).response,
      "Équipe créée. Tu en es le capitaine.",
    );
    if (ok) {
      setNom("");
      setVille("");
      setBio("");
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <EnTetePage
        surtitre="Ton collectif"
        titre="Mes équipes"
        accroche="Construis ton équipe, retrouve tes coéquipiers et prépare vos prochains matchs."
        chiffres={
          donnees && (
            <>
              <Chiffre
                valeur={String(donnees.teams.length)}
                legende="équipes"
              />
              <Chiffre
                valeur={String(donnees.invitations.length)}
                legende="invitations à traiter"
              />
            </>
          )
        }
      />
      <div aria-live="polite" className="my-5">
        {message && <p className="text-citron">{message}</p>}
        {erreur && <Alerte>{erreur}</Alerte>}
      </div>
      {donnees === undefined && (
        <p className="text-sauge">Chargement des équipes…</p>
      )}
      {donnees === null && (
        <div className="flex flex-col items-start gap-4">
          <Alerte>Impossible de charger les équipes.</Alerte>
          <button
            type="button"
            className="lien-secondaire"
            onClick={() => {
              setDonnees(undefined);
              setEssai((n) => n + 1);
            }}
          >
            Réessayer
          </button>
        </div>
      )}
      {donnees && (
        <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-10">
            <DefisARelever
              equipes={donnees.teams}
              me={donnees.me}
              occupe={occupe}
              agir={agir}
              essai={essai}
            />
            {donnees.invitations.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-titre text-2xl font-bold text-papier">
                  Invitations à traiter
                </h2>
                {donnees.invitations.map((i) => (
                  <article
                    key={i.id}
                    className="border border-sauge/20 bg-nuit-claire/80 p-5"
                  >
                    <h3 className="font-semibold text-papier">
                      {donnees.names[i.teamId] ?? "Équipe"}
                    </h3>
                    <p className="my-2 text-sauge">
                      {i.type === "INVITATION"
                        ? "Tu as été invité à rejoindre cette équipe."
                        : "Un joueur demande à rejoindre ton équipe."}
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={occupe}
                        className="bouton-principal"
                        onClick={() =>
                          void agir(
                            async () =>
                              (
                                await api.team.POST(
                                  "/api/v1/invitations/{id}/accept",
                                  { params: { path: { id: i.id } } },
                                )
                              ).response,
                            "Invitation acceptée.",
                          )
                        }
                      >
                        Accepter
                      </button>
                      <button
                        type="button"
                        disabled={occupe}
                        className="bouton-contour"
                        onClick={() =>
                          void agir(
                            async () =>
                              (
                                await api.team.POST(
                                  "/api/v1/invitations/{id}/decline",
                                  { params: { path: { id: i.id } } },
                                )
                              ).response,
                            "Invitation refusée.",
                          )
                        }
                      >
                        Refuser
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}
            <section className="space-y-5">
              <h2 className="font-titre text-2xl font-bold text-papier">
                Tes collectifs
              </h2>
              {donnees.teams.length === 0 && (
                <p className="text-sauge">
                  Tu ne fais encore partie d’aucune équipe. Crée la première,
                  ou rejoins-en une avec le code de son capitaine.
                </p>
              )}
              {donnees.teams.map((team) => (
                <CarteEquipe
                  key={team.id}
                  team={team}
                  me={donnees.me}
                  occupe={occupe}
                  agir={agir}
                />
              ))}
            </section>
          </div>
          <div className="space-y-10">
          <section className="h-fit border border-sauge/20 bg-nuit-claire/80 p-6">
            <h2 className="mb-5 font-titre text-2xl font-bold text-papier">
              Créer une équipe
            </h2>
            <form onSubmit={creer} className="space-y-4">
              <Champ
                libelle="Nom de l’équipe"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                required
                minLength={2}
                maxLength={60}
              />
              <Champ
                libelle="Ville (facultatif)"
                value={ville}
                onChange={(e) => setVille(e.target.value)}
                maxLength={60}
              />
              <Champ
                libelle="Description (facultatif)"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={280}
              />
              <button
                type="submit"
                className="bouton-principal w-full"
                disabled={occupe || nom.trim().length < 2}
              >
                Créer mon équipe
              </button>
            </form>
          </section>
          <RejoindreEquipe mesEquipes={donnees.teams.map((t) => t.id)} />
          </div>
        </div>
      )}
    </main>
  );
}

type Action = (
  operation: () => Promise<Response>,
  confirmation: string,
) => Promise<boolean>;

type TeamStats = ReviewComponents["schemas"]["TeamStats"];

// SCRUM-169 : bilan de l'équipe dans ses matchs entre équipes (review-service).
function BilanEquipe({ teamId }: { teamId: string }) {
  const [bilan, setBilan] = useState<TeamStats | null>(null);
  useEffect(() => {
    let actif = true;
    api.review
      .GET("/api/v1/team-stats/{teamId}", { params: { path: { teamId } } })
      .then(({ data }) => {
        if (actif && data) setBilan(data);
      })
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, [teamId]);
  if (!bilan) return null;
  if (!bilan.matchesPlayed)
    return (
      <p className="text-sauge">Pas encore de match contre une autre équipe.</p>
    );
  return (
    <dl
      aria-label="Bilan de l’équipe"
      className="grid grid-cols-3 gap-3 text-center sm:grid-cols-6"
    >
      {(
        [
          ["Matchs", bilan.matchesPlayed],
          ["Victoires", bilan.wins],
          ["Nuls", bilan.draws],
          ["Défaites", bilan.losses],
          ["Buts pour", bilan.goalsFor],
          ["Buts contre", bilan.goalsAgainst],
        ] as const
      ).map(([libelle, valeur]) => (
        <div key={libelle} className="border border-sauge/20 p-2">
          <dt className="text-xs text-sauge">{libelle}</dt>
          <dd className="font-titre text-2xl font-extrabold text-papier">
            {valeur}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function CarteEquipe({
  team,
  me,
  occupe,
  agir,
}: {
  team: Team;
  me: string;
  occupe: boolean;
  agir: Action;
}) {
  const role = team.members?.find((m) => m.userId === me)?.role;
  const peutInviter = role === "CAPTAIN" || role === "VICE_CAPTAIN";
  const [recherche, setRecherche] = useState("");
  const [joueurs, setJoueurs] = useState<Joueur[]>([]);
  // Membres trouvés par la recherche : le capitaine peut leur passer le brassard.
  const [membres, setMembres] = useState<Joueur[]>([]);
  const [futur, setFutur] = useState<Joueur | null>(null);
  const [copie, setCopie] = useState("");
  const [rechercheEtat, setRechercheEtat] = useState("");
  const [cherche, setCherche] = useState(false);
  const [confirme, setConfirme] = useState(false);

  async function chercher(e: FormEvent) {
    e.preventDefault();
    setCherche(true);
    setRechercheEtat("");
    setJoueurs([]);
    setMembres([]);
    setFutur(null);
    try {
      const { data } = await api.identity.GET("/api/v1/users", {
        params: { query: { displayName: recherche.trim() } },
      });
      if (!data) {
        setRechercheEtat("Recherche impossible.");
        return;
      }
      const resultats = data.filter(
        (j) => !team.members?.some((m) => m.userId === j.id),
      );
      const coequipiers =
        role === "CAPTAIN"
          ? data.filter(
              (j) =>
                j.id !== me && team.members?.some((m) => m.userId === j.id),
            )
          : [];
      setJoueurs(resultats);
      setMembres(coequipiers);
      if (!resultats.length && !coequipiers.length)
        setRechercheEtat("Aucun joueur disponible.");
    } catch {
      setRechercheEtat("Recherche impossible.");
    } finally {
      setCherche(false);
    }
  }

  async function copierLien() {
    try {
      await navigator.clipboard.writeText(lienEquipe(team.id));
      setCopie("Lien copié.");
    } catch {
      setCopie("Copie impossible : sélectionne le code et copie-le.");
    }
  }

  async function passerBrassard(j: Joueur) {
    const ok = await agir(
      async () =>
        (
          await api.team.POST("/api/v1/teams/{id}/captain", {
            params: { path: { id: team.id } },
            body: { userId: j.id },
          })
        ).response,
      `${j.displayName} est le nouveau capitaine.`,
    );
    if (ok) {
      setMembres([]);
      setFutur(null);
    }
  }

  return (
    <article className="space-y-5 border border-sauge/20 bg-nuit-claire/80 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-titre text-3xl font-extrabold text-papier">
            {team.name}
          </h3>
          {team.city && <p className="text-sauge">{team.city}</p>}
        </div>
        {role && (
          <span className="rounded-full border border-citron px-3 py-1 text-sm font-semibold text-citron">
            {roles[role]}
          </span>
        )}
      </div>
      {team.bio && <p className="text-sauge">{team.bio}</p>}
      <p className="text-sauge">{team.members?.length ?? 0} membre(s)</p>
      {team.id && <BilanEquipe teamId={team.id} />}
      {peutInviter && (
        <div className="space-y-3 border-t border-sauge/20 pt-5">
          <h4 className="font-semibold text-papier">Inviter un joueur</h4>
          <form onSubmit={chercher} className="flex flex-wrap items-end gap-3">
            <div className="min-w-48 flex-1">
              <Champ
                libelle="Surnom du joueur"
                value={recherche}
                onChange={(e) => {
                  setRecherche(e.target.value);
                  setJoueurs([]);
                  setMembres([]);
                  setFutur(null);
                }}
                minLength={3}
                maxLength={40}
                required
              />
            </div>
            <button
              type="submit"
              className="bouton-contour"
              disabled={cherche || recherche.trim().length < 3}
            >
              Rechercher
            </button>
          </form>
          {rechercheEtat && (
            <p role="status" className="text-sauge">
              {rechercheEtat}
            </p>
          )}
          {joueurs.map((j) => (
            <div
              key={j.id}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <span className="text-papier">{j.displayName}</span>
              <button
                type="button"
                disabled={occupe}
                className="lien-secondaire"
                onClick={async () => {
                  if (
                    await agir(
                      async () =>
                        (
                          await api.team.POST(
                            "/api/v1/teams/{id}/invitations",
                            {
                              params: { path: { id: team.id } },
                              body: { userId: j.id },
                            },
                          )
                        ).response,
                      "Invitation envoyée.",
                    )
                  )
                    setJoueurs((js) => js.filter((x) => x.id !== j.id));
                }}
              >
                Inviter {j.displayName}
              </button>
            </div>
          ))}
          {membres.map((j) => (
            <div
              key={j.id}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <span className="text-papier">{j.displayName} · membre</span>
              <button
                type="button"
                disabled={occupe}
                className="lien-secondaire"
                onClick={() => setFutur(j)}
              >
                Nommer {j.displayName} capitaine
              </button>
            </div>
          ))}
          {futur && (
            <div
              role="group"
              aria-label="Confirmer le changement de capitaine"
              className="flex flex-wrap items-center gap-3"
            >
              <p className="text-papier">
                Passer le brassard à {futur.displayName} ? Tu ne seras plus
                capitaine.
              </p>
              <button
                type="button"
                disabled={occupe}
                className="bouton-contour"
                onClick={() => void passerBrassard(futur)}
              >
                Confirmer le nouveau capitaine
              </button>
              <button
                type="button"
                className="lien-secondaire"
                onClick={() => setFutur(null)}
              >
                Garder le brassard
              </button>
            </div>
          )}
          {role === "CAPTAIN" && (team.members?.length ?? 0) > 1 && (
            <p className="text-sm text-sauge">
              Pour passer le brassard, recherche un membre de l’équipe.
            </p>
          )}
          <div className="space-y-2 pt-2">
            <h4 className="font-semibold text-papier">Code de l’équipe</h4>
            <p className="text-sm break-all text-papier select-all">
              {team.id}
            </p>
            <p className="text-sm text-sauge">
              Un joueur qui a ce code peut demander à rejoindre l’équipe. Tu
              acceptes ou refuses chaque demande.
            </p>
            <button
              type="button"
              className="lien-secondaire"
              onClick={() => void copierLien()}
            >
              Copier le lien
            </button>
            {copie && (
              <p role="status" className="text-sm text-sauge">
                {copie}
              </p>
            )}
          </div>
        </div>
      )}
      {confirme ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sauge">Quitter cette équipe ?</p>
          <button
            type="button"
            disabled={occupe}
            className="bouton-contour"
            onClick={() =>
              void agir(
                async () =>
                  (
                    await api.team.POST("/api/v1/teams/{id}/leave", {
                      params: { path: { id: team.id } },
                    })
                  ).response,
                "Équipe quittée.",
              )
            }
          >
            Confirmer le départ
          </button>
          <button
            type="button"
            className="lien-secondaire"
            onClick={() => setConfirme(false)}
          >
            Annuler
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={occupe}
          className="lien-secondaire"
          onClick={() => setConfirme(true)}
        >
          Quitter l’équipe
        </button>
      )}
    </article>
  );
}
