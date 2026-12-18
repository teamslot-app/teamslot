# Contexte de build = racine du dépôt (ADR-015, règle 6) :
#   docker build -f services/identity-service/Dockerfile .
FROM maven:3.9-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320 AS build
WORKDIR /app
# Tous les pom.xml : le réacteur Maven lit tous les modules listés par le parent
# (sinon « Child module does not exist »). A compléter quand un module est ajouté au parent.
COPY pom.xml ./
COPY libs/events/pom.xml libs/events/
COPY services/service-template/pom.xml services/service-template/
COPY services/identity-service/pom.xml services/identity-service/
COPY services/payment-service/pom.xml services/payment-service/
COPY services/match-service/pom.xml services/match-service/
COPY services/venue-service/pom.xml services/venue-service/
COPY services/notification-service/pom.xml services/notification-service/
COPY services/team-service/pom.xml services/team-service/
COPY services/messaging-service/pom.xml services/messaging-service/
COPY services/search-service/pom.xml services/search-service/
COPY services/review-service/pom.xml services/review-service/
# Sources : seulement le service et les modules dont il dépend (libs/events depuis SCRUM-147)
COPY libs/events/src libs/events/src
COPY services/identity-service/src services/identity-service/src
# Cache BuildKit des dépendances Maven : réutilisé d'un build à l'autre, jamais copié dans l'image
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -q -pl services/identity-service -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70
RUN addgroup -S -g 101 app && adduser -S -u 100 -G app app
# PROVISOIRE (CVE-2026-140044 busybox, CVE-2026-107494 et CVE-2026-124709 openssl, HIGH) : l'image
# 21-jre-alpine n'est pas encore republiée avec ces correctifs Alpine. A retirer dès qu'une nouvelle
# empreinte les contient (même démarche que SCRUM-121). Après la création de l'utilisateur :
# le script d'installation du nouveau busybox prend le gid 101 s'il est encore libre.
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client openssl libssl3 libcrypto3 sqlite-libs
WORKDIR /app
COPY --from=build /app/services/identity-service/target/*.jar app.jar
USER 100
EXPOSE 8081
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
