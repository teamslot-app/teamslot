# messaging-service — SCRUM-51

Chat privé des matchs de groupe, conformément aux routes HTTP du contrat [messaging.yaml](../../docs/api/messaging.yaml).

Le service crée sa vue des participants à partir de match.created (organisateur), match.participant_added (comptes uniquement) et match.join_accepted ; le processeur idempotent déjà partagé par les services filtre les doublons. PostgreSQL conserve messages, repères de lecture et participants. Les messages sont textuels, l'identité vient du JWT, les réponses portant des messages sont no-store. L'envoi déduplique clientMessageId par expéditeur et limite à 10 nouveaux messages sur 10 secondes, même avec plusieurs requêtes simultanées.

Le transport WebSocket/STOMP reste un canal de notifications : JWT dans l'en-tête Authorization de CONNECT, contrôle de participation à chaque SUBSCRIBE, seuls les messages de typing vides sont reçus sur SEND. Les sessions expirées sont fermées et ne reçoivent plus de messages. Les événements MESSAGE et READ sont diffusés après la validation de la transaction. Le broker simple est destiné à une seule réplique du service.

## Exécution locale

Définir MESSAGING_DB_PASSWORD dans deploy/.env (valeur aléatoire dédiée), en plus de POSTGRES_ADMIN_PASSWORD existant. Puis :

    cd deploy
    docker compose --profile chat up -d --build

Le gateway route /api/v1/conversations, /api/v1/matches/{matchId}/messages, /api/v1/matches/{matchId}/read et /ws. Le service local écoute sur 8087 ; seuls les clients avec JWT de compte joueur sont autorisés à accéder aux discussions.

Les origines autorisées de la connexion WebSocket sont configurables via MESSAGING_ALLOWED_ORIGINS ; paramétrer l'origine réelle lors de l'intégration de la démo. Le profil chat n'est pas activé sur le staging AKS. Le front web joueur est disponible localement en définissant VITE_CHAT_ENABLED=true avant npm run dev dans frontend/apps/teamslot (profil chat actif). Configurer MESSAGING_ALLOWED_ORIGINS avec l'origine réelle du navigateur. Le front utilise les routes HTTP pour l'historique et le rattrapage et STOMP pour les notifications. Le JWT reste en mémoire. Le proxy Vite et nginx relaient /ws sur la même origine ; le build Docker accepte l'argument VITE_CHAT_ENABLED (false par défaut). L'activation AKS, le client mobile, la messagerie permanente d'équipe et la projection des défis entre équipes restent à intégrer.

## Tests

    ./mvnw -pl services/messaging-service -am test -Dtest=ChatApiTests,StompAuthorizationTests,ChatSocketIntegrationTests -Dsurefire.failIfNoSpecifiedTests=false

Les tests HTTP utilisent PostgreSQL Testcontainers. Les tests STOMP vérifient l'autorisation des connexions/abonnements et l'interdiction des envois directs vers les topics.

Le test WebSocket vérifie la diffusion après enregistrement PostgreSQL vers un participant authentifié.
