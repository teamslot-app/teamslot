"""Vérifie les filtres avec des fichiers CRI synthétiques et une sortie locale."""

import collections
import json
import pathlib
import re
import shutil
import subprocess
import tempfile
import time
import uuid


FIXTURE = "CHAMP_PRIVE_DE_TEST"
STAMP = "2026-12-16T18:00:00.123456789Z"


def docker(*args, **kwargs):
    return subprocess.run(["docker", *args], check=True, text=True, capture_output=True,
                          timeout=120, **kwargs).stdout


def append(root, namespace, pod, container, message):
    directory = root / "pods" / f"{namespace}_{pod}_test" / container
    directory.mkdir(parents=True, exist_ok=True)
    with (directory / "0.log").open("a", encoding="utf-8") as stream:
        line = json.dumps(message, ensure_ascii=False) if isinstance(message, dict) else message
        stream.write(f"{STAMP} stdout F {line}\n")


def fixtures(root):
    for service in ("identity", "match", "notification", "payment"):
        name = f"{service}-service"
        log = {"logger_name": f"ma.teamslot.{service}.adapter.in.web.CorrelationIdFilter",
               "message": f"GET /test/{FIXTURE} -> 200", "correlationId": FIXTURE}
        append(root, "staging", f"{name}-56acbf-aaaa", name, log)
        append(root, "staging", f"{name}-56acbf-aaaa", name, log | {"logger_name": "inconnu"})
        append(root, "staging", f"{name}-56acbf-aaaa", name, log | {"message": "GET /actuator/health -> 200"})
        append(root, "autre", f"{name}-56acbf-aaaa", name, log)
    for logger, message in (
        ("ma.teamslot.venue.application.AdministrationDossiersService", f"Admin {FIXTURE} consulte le dossier 7 (EN_ATTENTE)"),
        ("autre.logger", f"Admin {FIXTURE} valide le dossier 7"),
    ):
        append(root, "staging", "venue-service-56acbf-aaaa", "venue-service", {"logger_name": logger, "message": message})
    append(root, "argocd", "argocd-application-controller-0", "argocd-application-controller",
           'level=info msg="updated \'argocd/teamslot-staging\' operation (phase: Succeeded)" dest-server=' + FIXTURE)
    append(root, "argocd", "argocd-application-controller-0", "argocd-application-controller",
           {"msg": "updated 'autre-application' operation (phase: Succeeded)", "repo": FIXTURE})
    append(root, "argocd", "argocd-application-controller-0", "argocd-application-controller",
           {"msg": "updated 'teamslot-staging' operation (phase: Failed)", "repo": FIXTURE})
    append(root, "staging", "gateway-56acbf-aaaa", "gateway", {
        "logger_name": "ma.teamslot.apigateway.security.SecurityEventLogFilter",
        "evenement": "acces_refuse", "statut": 403, "client": "01020304", "chemin": "/" + FIXTURE,
    })


def records(output):
    for line in output.splitlines():
        if not line.startswith("{"):
            continue
        row = json.loads(line)
        if "service" in row:
            yield row


def verify():
    directory = pathlib.Path(__file__).resolve().parent
    daemonset = (directory / "daemonset.yaml").read_text(encoding="utf-8")
    image = re.search(r"(?m)^\s*image: (ghcr\.io/fluent/fluent-bit:[^\s]+)$", daemonset).group(1)
    with tempfile.TemporaryDirectory(prefix="teamslot-filtres-") as path:
        root = pathlib.Path(path)
        config = root / "config"
        config.mkdir()
        fixtures(root)
        for name in ("parsers.conf", "gateway.lua", "services.lua"):
            shutil.copyfile(directory / name, config / name)
        original = (directory / "fluent-bit.conf").read_text(encoding="utf-8")
        inputs = original.split("[OUTPUT]", maxsplit=1)[0]
        test_config = inputs.replace("Read_From_Head Off", "Read_From_Head On").replace("Flush 5", "Flush 1")
        (config / "fluent-bit.conf").write_text(
            test_config + "[OUTPUT]\n    Name stdout\n    Match teamslot.*\n    Format json_lines\n", encoding="utf-8",
        )
        name = f"teamslot-filtres-{uuid.uuid4().hex[:10]}"
        try:
            docker("run", "-d", "--rm", "--name", name, "--network", "none", "--memory", "160m", "--cpus", "0.25",
                   "--tmpfs", "/var/lib/fluent-bit",
                   "--mount", f"type=bind,src={root / 'pods'},dst=/host/var/log/pods,readonly",
                   "--mount", f"type=bind,src={config},dst=/etc/teamslot-fluent-bit,readonly",
                   image, "-c", "/etc/teamslot-fluent-bit/fluent-bit.conf")
            time.sleep(10)
            output = docker("logs", name)
            found = list(records(output))
            observed = collections.Counter((row["service"]["name"], row["app"]["evenement"]) for row in found)
            expected = collections.Counter({
                **{(f"{service}-service", "requete_http"): 1 for service in ("identity", "match", "notification", "payment")},
                ("venue-service", "dossier_consulte"): 1, ("argocd", "synchronisation"): 2,
                ("gateway", "acces_refuse"): 1,
            })
            assert observed == expected, observed
            assert all(set(row) <= {"date", "@timestamp", "service", "app"} for row in found)
            assert FIXTURE not in json.dumps(found)
            assert {row["app"]["phase"] for row in found if row["service"]["name"] == "argocd"} == {"Succeeded", "Failed"}
            print(f"{len(found)} documents filtrés, aucun champ privé de test en sortie.")
        finally:
            subprocess.run(["docker", "stop", "-t", "1", name], capture_output=True, timeout=15)


if __name__ == "__main__":
    verify()
