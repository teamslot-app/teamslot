# search-service — SCRUM-53

Recherche géographique des terrains et des matchs ouverts selon [search.yaml](../../docs/api/search.yaml).
PostgreSQL contient un index de lecture sans données personnelles (ADR-012, adaptation Azure proposée).
Le profil local consomme les événements Kafka déjà produits : venue.created, match.created,
match.spots_opened, match.join_accepted, match.cancelled. Pour chaque événement de match, une lecture
HTTP interne du service match retourne seulement l'état public de découverte et sa révision.
Les écritures idempotentes ignorent les révisions obsolètes. Un match sans places, annulé ou commencé
n'apparaît pas dans les résultats. Une distance de Haversine trie les résultats, avec pagination stable.
Le rayon est plafonné à 20 km, la page à 50 résultats, les dates à 30 jours et la passerelle applique
60 recherches par minute et par client. Le cache public dure 30 secondes, les coordonnées ne sont pas
journalisées par les filtres applicatifs ni par nginx sur les routes de recherche.

## Exécution locale

Définir SEARCH_DB_PASSWORD (valeur dédiée) dans deploy/.env et lancer depuis deploy :

    docker compose --profile search up -d --build

La passerelle route /api/v1/search/venues et /api/v1/search/matches/open vers le service.
Lancer le front depuis frontend/apps/teamslot avec VITE_SEARCH_ENABLED=true avant npm run dev ;
la route /recherche est publique et permet de choisir une ville ou des coordonnées, puis le rayon.
Le front arrondit les coordonnées à 3 décimales et ne sollicite pas la géolocalisation du navigateur.

Le profil ne déploie aucune ressource AKS/Azure. La mise en service nécessite l'examen de l'adaptation
ADR et un bootstrap si les événements historiques ne sont plus conservés dans Kafka, ainsi que
les NetworkPolicies (Kafka, PostgreSQL, point de lecture interne match, gateway).
La carte interactive, la recherche d'équipes adverses, les clients mobiles et l'index des créneaux libres
restent à intégrer ; les créneaux d'un terrain sont accessibles par les routes existantes et
la recherche de joueurs par surnom existe dans identity-service (SCRUM-82).

## Validation locale

    ./mvnw -pl services/search-service,services/match-service -am test -Dtest=SearchApiTests,OpenMatchesTests -Dsurefire.failIfNoSpecifiedTests=false
