FROM maven:3.9-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests

FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70
RUN addgroup -S -g 101 app && adduser -S -u 100 -G app app
# PROVISOIRE (CVE-2026-140044 busybox, CVE-2026-107494 et CVE-2026-124709 openssl, HIGH) : l'image
# 21-jre-alpine n'est pas encore republiée avec ces correctifs Alpine. A retirer dès qu'une nouvelle
# empreinte les contient (même démarche que SCRUM-121). Après la création de l'utilisateur :
# le script d'installation du nouveau busybox prend le gid 101 s'il est encore libre.
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client openssl libssl3 libcrypto3 sqlite-libs
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
USER 100
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
