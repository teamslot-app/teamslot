"""Télécharge les blobs d’audit AKS avec l’identité de la VM et prépare Filebeat."""

import hashlib
import json
import os
import pathlib
import subprocess
import tempfile
import time
import urllib.parse


CONTAINER = "https://stteamslotaudit5917.blob.core.windows.net/insights-logs-kube-audit-admin"
STATE = pathlib.Path.home() / ".local/state/teamslot-siem/audit"


def azcopy(*arguments, directory):
    binary = STATE / "bin/azcopy"
    env = os.environ | {
        "AZCOPY_AUTO_LOGIN_TYPE": "MSI",
        "AZCOPY_LOG_LOCATION": directory,
        "AZCOPY_JOB_PLAN_LOCATION": directory,
    }
    return subprocess.check_output([binary, *arguments, "--output-type=json"], text=True, env=env, timeout=180)


def records(path):
    with path.open(encoding="utf-8-sig") as stream:
        for line in stream:
            if not line.strip():
                continue
            record = json.loads(line)
            yield from record.get("records", [record])


def sanitize(record):
    audit = record.get("properties", {}).get("log")
    if isinstance(audit, str):
        audit = json.loads(audit)
    if not isinstance(audit, dict):
        return None
    ref = audit.get("objectRef") or {}
    if ref.get("namespace") != "staging":
        return None
    username = (audit.get("user") or {}).get("username")
    stage = audit.get("stage")
    when = audit.get("stageTimestamp") or audit.get("requestReceivedTimestamp")
    audit_id = audit.get("auditID")
    if not all((username, when, audit_id, stage, audit.get("verb"), ref.get("resource"))):
        return None
    if username.startswith("system:serviceaccount:kube-system:"):
        username = "system:serviceaccount:kube-system:masque"
    elif username.startswith("system:node:"):
        username = "system:node:masque"
    elif username not in ("system:serviceaccount:argocd:argocd-application-controller", "system:kube-controller-manager"):
        username = "acteur-hors-automatisation"
    stable_id = hashlib.sha256(f"{audit_id}:{stage}".encode()).hexdigest()
    return {
        "document_id": stable_id,
        "audit_time": when,
        "kubernetes": {"audit": {
            "verb": audit["verb"], "stage": stage, "user": {"username": username},
            "objectRef": {key: ref[key] for key in ("namespace", "resource", "subresource") if ref.get(key)},
        }},
    }


def collect():
    os.umask(0o077)
    inbox = STATE / "inbox"
    inbox.mkdir(parents=True, exist_ok=True)
    checkpoints = STATE / "checkpoints"
    checkpoints.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".audit-", dir=STATE) as temporary:
        raw = pathlib.Path(temporary) / "sample.json"
        listing = azcopy("list", CONTAINER, "--properties=LastModifiedTime", directory=temporary)
        for line in listing.splitlines():
            message = json.loads(line)
            if message.get("MessageType") != "ListObject":
                continue
            blob = json.loads(message["MessageContent"])
            path = blob.get("Path", "")
            if not path.endswith("/PT1H.json"):
                continue
            name = hashlib.sha256(path.encode()).hexdigest()
            version = json.dumps(blob, sort_keys=True)
            checkpoint = checkpoints / name
            if blob.get("LastModifiedTime") and checkpoint.exists() and checkpoint.read_text() == version:
                continue
            azcopy("copy", CONTAINER + "/" + urllib.parse.quote(path, safe="/="),
                   str(raw), "--overwrite=true", directory=temporary)
            pending = pathlib.Path(temporary) / "events.ndjson"
            count = 0
            with pending.open("w") as events:
                for record in records(raw):
                    document = sanitize(record)
                    if document is not None:
                        events.write(json.dumps(document) + "\n")
                        count += 1
            if count:
                with pending.open("rb") as events:
                    digest = hashlib.file_digest(events, "sha256").hexdigest()
                pending.replace(inbox / f"{digest}.ndjson")
            marker = pathlib.Path(temporary) / "checkpoint"
            marker.write_text(version)
            marker.replace(checkpoint)
            print(f"Fichier horaire traité. Événements staging retenus = {count}.", flush=True)
    for path in inbox.glob("*.ndjson"):
        if path.stat().st_mtime < time.time() - 8 * 86400:
            path.unlink()


if __name__ == "__main__":
    collect()
