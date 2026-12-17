# team-service — SCRUM-80

Implémentation du contrat [team.yaml](../../docs/api/team.yaml) et de l’[ADR-007](../../docs/adr/ADR-007-equipes-joueurs.md).

Le JWT validé par le service fournit le compte appelant. Les rôles d’équipe sont déterminés par PostgreSQL. Chaque mutation d’une équipe verrouille sa ligne, y compris l’invitation et le départ du capitaine. Les événements de la même transaction passent par l’outbox commune. Une invitation reste valable sept jours (paramètre configurable). Les départs conservent l’historique ; la dernière sortie archive l’équipe.

## Exécution locale avec le reste de la plateforme

Dans deploy/.env, définir TEAM_DB_PASSWORD avec une valeur aléatoire propre et conserver POSTGRES_ADMIN_PASSWORD existant. Ne rien commiter de ce fichier.

    cd deploy
    docker compose --profile teams up -d --build

Le profil teams démarre une base locale isolée et team-service. Le compte applicatif est propriétaire de sa seule base, sans privilège d'administration PostgreSQL. La passerelle expose /api/v1/teams et /api/v1/invitations. Il faut un JWT de joueur valide pour effectuer les appels. Les ID d’invitations sont fournis dans la réponse de création.

Le service est disponible en local sur le profil optionnel. Le déploiement AKS et les écrans web/mobile ainsi que la consommation des événements d’équipe par les services associés restent à intégrer avant une démonstration utilisateur complète.

## Validation

    ./mvnw -pl services/team-service -am test -Dtest=TeamApiTests -Dsurefire.failIfNoSpecifiedTests=false

La suite démarre PostgreSQL via Testcontainers et vérifie le contrat, les droits du capitaine et des membres, l’expiration, les doublons, l’appartenance à plusieurs équipes, les départs et l’outbox.

### Interface joueur

Avec le profil Docker Compose `teams` actif, démarrer le front de développement depuis
`frontend/apps/teamslot` avec la variable `VITE_TEAMS_ENABLED=true`.
La route /equipes affiche les équipes du compte, permet leur création, la recherche de joueurs,
l'envoi et le traitement des invitations et le départ. Les listes sont filtrées côté serveur ;
les actions restent contrôlées par les rôles. Activer cette option uniquement lorsque le service
est joignable via la passerelle. L'overlay AKS de la démo ne déploie pas encore le service.
