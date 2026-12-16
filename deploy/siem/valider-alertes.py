"""Vérifie les trois règles Elastic Security avec des journaux synthétiques isolés.

Exécuter avec Python 3 sur la VM SIEM, sous le compte siemadmin.
Les règles du test sont désactivées à la fin et les preuves restent consultables.
"""

import base64
import datetime
import json
import pathlib
import ssl
import time
import urllib.request


def request(port, path, method="GET", data=None):
    state = pathlib.Path.home() / ".local/state/teamslot-siem"
    credentials = b"elastic:" + (state / "elastic-password").read_bytes().strip()
    headers = {
        "Authorization": "Basic " + base64.b64encode(credentials).decode(),
        "Content-Type": "application/json",
        "kbn-xsrf": "scrum-159-validation",
    }
    context = ssl.create_default_context(cafile=str(state / "tls/ca.crt"))
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(f"https://localhost:{port}{path}", body, headers, method=method)
    with urllib.request.urlopen(req, context=context, timeout=15) as response:
        return json.load(response)


RULES = (
    (
        "r1", "Échecs de connexion répétés", "threshold",
        'service.name.keyword:"gateway" and app.evenement.keyword:"acces_refuse" and '
        'app.chemin.keyword:"/api/v1/auth/login" and app.statut:(401 or 429)',
    ),
    (
        "r2", "Accès refusés répétés", "threshold",
        'service.name.keyword:"gateway" and app.evenement.keyword:"acces_refuse" and '
        'app.statut:403 and not app.chemin.keyword:"/api/v1/auth/login"',
    ),
    (
        "r3", "Opération Kubernetes hors déploiement", "query",
        'kubernetes.audit.objectRef.namespace:"staging" and '
        'kubernetes.audit.objectRef.resource:"pods" and '
        '((kubernetes.audit.verb:"create" and not kubernetes.audit.objectRef.subresource:*) '
        'or kubernetes.audit.objectRef.subresource:("exec" or "attach" or "portforward" or "ephemeralcontainers")) '
        'and kubernetes.audit.user.username:* and not kubernetes.audit.user.username:'
        '(system\\:serviceaccount\\:kube-system\\:* or "system:serviceaccount:argocd:argocd-application-controller" '
        'or system\\:node\\:* or "system:kube-controller-manager")',
    ),
)


def test_records():
    login = "/api/v1/auth/login"
    gateway = (
        [(login, 401, "synthetic-r1") for _ in range(5)]
        + [(login, 429, "synthetic-r1") for _ in range(5)]
        + [("other", 403, "synthetic-r2") for _ in range(10)]
        + [(login, 401, "synthetic-below-threshold") for _ in range(9)]
        + [("other", 403, "synthetic-below-threshold") for _ in range(9)]
        + [("other", 401, "synthetic-wrong-path") for _ in range(10)]
    )
    for path, status, client in gateway:
        yield "gateway", {
            "service": {"name": "gateway"},
            "app": {"evenement": "acces_refuse", "chemin": path, "statut": status, "client": client},
        }
    for namespace, username in (
        ("staging", "synthetic-operator"),
        ("staging", "system:serviceaccount:argocd:argocd-application-controller"),
        ("staging", "system:serviceaccount:kube-system:synthetic-controller"),
        ("staging", "system:node:synthetic-node"),
        ("synthetic-other", "synthetic-operator"),
    ):
        yield "audit", {
            "kubernetes": {"audit": {
                "objectRef": {"namespace": namespace, "resource": "pods", "subresource": "exec"},
                "verb": "create",
                "user": {"username": username},
            }},
        }


def validate():
    start = datetime.datetime.now(datetime.timezone.utc)
    run = start.strftime("%Y%m%d%H%M%S")
    prefix = f"teamslot-validation-scrum159-{run}"
    aliases = request(5601, "/api/detection_engine/index")
    indices = {kind: f"{prefix}-{kind}" for kind in ("gateway", "audit")}
    for kind, index in indices.items():
        mapping = {"@timestamp": {"type": "date"}}
        if kind == "audit":
            for field in ("objectRef.namespace", "objectRef.resource", "objectRef.subresource", "user.username", "verb"):
                mapping[f"kubernetes.audit.{field}"] = {"type": "keyword"}
        request(9200, f"/{index}", "PUT", {"mappings": {"properties": mapping}})

    for number, (kind, record) in enumerate(test_records(), 1):
        record["@timestamp"] = start.isoformat()
        record["labels"] = {"scrum159_validation": run}
        request(9200, f"/{indices[kind]}/_create/{number}", "PUT", record)
    for index in indices.values():
        request(9200, f"/{index}/_refresh", "POST")

    rules = {}
    try:
        for code, name, kind, query in RULES:
            rule_id = f"{prefix}-{code}"
            payload = {
                "rule_id": rule_id, "name": f"[TEST SCRUM-159] {name} — {run}",
                "description": "Validation sur des journaux synthétiques dédiés au test.",
                "type": kind, "language": "kuery", "query": query,
                "index": [indices["gateway" if kind == "threshold" else "audit"]],
                "interval": "1m", "from": "now-5m", "enabled": True,
                "severity": "high", "risk_score": 73, "tags": ["SCRUM-159", "Synthétique"],
                "actions": [],
            }
            if kind == "threshold":
                payload["threshold"] = {"field": ["app.client.keyword"], "value": 10}
            result = request(5601, "/api/detection_engine/rules", "POST", payload)
            rules[code] = (rule_id, result["id"])

        for _ in range(25):
            hits = request(9200, f"/{aliases['name']}/_search", "POST", {
                "size": 30,
                "query": {"terms": {"kibana.alert.rule.rule_id": [item[0] for item in rules.values()]}},
                "_source": ["kibana.alert.rule.rule_id", "kibana.alert.threshold_result",
                            "kubernetes.audit.user.username", "@timestamp"],
            })["hits"]["hits"]
            by_rule = {
                code: [hit for hit in hits if hit["_source"]["kibana.alert.rule.rule_id"] == rule_id]
                for code, (rule_id, _) in rules.items()
            }
            if all(by_rule.values()):
                break
            time.sleep(6)
        for code, expected in (("r1", "synthetic-r1"), ("r2", "synthetic-r2"), ("r3", "synthetic-operator")):
            hits = by_rule[code]
            if len(hits) != 1:
                raise RuntimeError(f"{code}: une alerte attendue, {len(hits)} trouvée(s)")
            source = hits[0]["_source"]
            if code == "r3":
                assert source["kubernetes"]["audit"]["user"]["username"] == expected, source
            else:
                result = source["kibana.alert.threshold_result"]
                assert result["count"] == 10 and result["terms"][0]["value"] == expected, source
            print(json.dumps({"rule": code, "run": run, "rule_uuid": rules[code][1],
                              "alert_id": hits[0]["_id"], "source": source}), flush=True)
    finally:
        for rule_id, _ in rules.values():
            request(5601, "/api/detection_engine/rules", "PATCH", {"rule_id": rule_id, "enabled": False})


if __name__ == "__main__":
    validate()
