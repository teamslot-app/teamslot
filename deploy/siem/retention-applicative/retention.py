"""Applique la rétention des journaux applicatifs de staging."""

import argparse
import base64
import datetime
import json
import os
import pathlib
import ssl
import urllib.request


INDEX = "teamslot-logs-staging"
STATE = pathlib.Path.home() / ".local/state/teamslot-siem"
KEY = STATE / "retention-applicative.key"
RETENTION = datetime.timedelta(days=7)


def elastic(path, authorization, payload):
    context = ssl.create_default_context(cafile=str(STATE / "tls/ca.crt"))
    request = urllib.request.Request(
        "https://localhost:9200" + path,
        data=json.dumps(payload).encode(),
        headers={"Authorization": authorization, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, context=context, timeout=180) as response:
        return json.load(response)


def prepare():
    if KEY.exists():
        raise SystemExit("Clé de rétention déjà présente.")
    admin = base64.b64encode(b"elastic:" + (STATE / "elastic-password").read_bytes().strip()).decode()
    result = elastic("/_security/api_key", "Basic " + admin, {
        "name": "teamslot-retention-applicative",
        "role_descriptors": {"retention_staging": {
            "cluster": [],
            "indices": [{"names": [INDEX], "privileges": ["read", "delete"]}],
        }},
    })
    descriptor = os.open(KEY, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w") as stream:
        stream.write(result["encoded"] + "\n")


def retention_query(now):
    cutoff = now - RETENTION
    return {"query": {"range": {"@timestamp": {"lt": cutoff.isoformat()}}}}


def run(apply):
    authorization = "ApiKey " + KEY.read_text().strip()
    request = retention_query(datetime.datetime.now(datetime.timezone.utc))
    result = elastic(f"/{INDEX}/_count", authorization, request)
    if result["_shards"]["failed"]:
        raise SystemExit("Comptage incomplet. Aucune purge lancée.")
    count = result["count"]
    print(f"Documents arrivés à expiration : {count}")
    if not apply or count == 0:
        return
    result = elastic(f"/{INDEX}/_delete_by_query?conflicts=proceed&requests_per_second=100",
                     authorization, request)
    print(f"Documents supprimés : {result['deleted']}. Conflits : {result['version_conflicts']}.")
    if result["timed_out"] or result["failures"] or result["version_conflicts"]:
        raise SystemExit("Purge incomplète. Vérifier le service de rétention avant le prochain passage.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--preparer", action="store_true", help="Créer la clé Elasticsearch restreinte")
    mode.add_argument("--appliquer", action="store_true", help="Supprimer les documents expirés")
    args = parser.parse_args()
    if args.preparer:
        prepare()
    else:
        run(args.appliquer)
