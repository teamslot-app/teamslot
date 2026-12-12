# SCRUM-129 : image du scan ZAP du staging, épinglée par version ET par empreinte (SCRUM-84).
# Ce fichier n'existe que pour que Dependabot (écosystème docker, .github/dependabot.yml) propose
# les nouvelles versions de ZAP : le workflow zap-staging.yml construit cette image et l'utilise telle quelle.
FROM ghcr.io/zaproxy/zaproxy:2.17.1@sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c
# Utilisateur non root de l'image officielle (Trivy DS002)
USER zap
