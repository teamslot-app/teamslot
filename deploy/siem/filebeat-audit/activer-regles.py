"""Active les règles SCRUM-159 sur les index réels depuis la VM SIEM."""

import base64
import json
import pathlib
import ssl
import urllib.error
import urllib.request


def kibana(path, method="GET", payload=None):
    state = pathlib.Path.home() / ".local/state/teamslot-siem"
    credentials = b"elastic:" + (state / "elastic-password").read_bytes().strip()
    headers = {
        "Authorization": "Basic " + base64.b64encode(credentials).decode(),
        "Content-Type": "application/json",
        "kbn-xsrf": "teamslot-scrum159",
    }
    request = urllib.request.Request(
        "https://localhost:5601" + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers=headers, method=method,
    )
    context = ssl.create_default_context(cafile=str(state / "tls/ca.crt"))
    with urllib.request.urlopen(request, context=context, timeout=15) as response:
        return json.load(response)


gateway = 'service.name.keyword:"gateway" and app.evenement.keyword:"acces_refuse" and '
RULES = (
    ("r1", "Échecs de connexion répétés", "teamslot-logs-staging", "threshold",
     gateway + 'app.chemin.keyword:"/api/v1/auth/login" and app.statut:(401 or 429)', "now-5m"),
    ("r2", "Accès refusés répétés", "teamslot-logs-staging", "threshold",
     gateway + 'app.statut:403 and not app.chemin.keyword:"/api/v1/auth/login"', "now-5m"),
    ("r3", "Opération Kubernetes hors déploiement", "teamslot-audit-staging-*", "query",
     'kubernetes.audit.objectRef.namespace:"staging" and kubernetes.audit.stage:"ResponseComplete" and '
     'kubernetes.audit.objectRef.resource:"pods" and kubernetes.audit.user.username:"acteur-hors-automatisation" and '
     '((kubernetes.audit.verb:"create" and not kubernetes.audit.objectRef.subresource:*) '
     'or kubernetes.audit.objectRef.subresource:("exec" or "attach" or "portforward" or "ephemeralcontainers"))', "now-1h"),
)


def activate():
    endpoint = "/api/detection_engine/rules"
    for code, name, index, kind, query, lookback in RULES:
        rule_id = f"teamslot-scrum159-{code}"
        definition = {
            "rule_id": rule_id, "name": f"TeamSlot {code.upper()} — {name}",
            "description": "Détection sur les journaux du staging de TeamSlot. SCRUM-159.",
            "type": kind, "language": "kuery", "query": query, "index": [index],
            "interval": "1m", "from": lookback, "enabled": True,
            "severity": "high" if code != "r2" else "medium", "risk_score": 73 if code != "r2" else 47,
            "tags": ["TeamSlot", "SCRUM-159", "Staging"], "actions": [],
        }
        if kind == "threshold":
            definition["threshold"] = {"field": ["app.client.keyword"], "value": 10}
        try:
            existing = kibana(endpoint + "?rule_id=" + rule_id)
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise
            result = kibana(endpoint, "POST", definition)
        else:
            if existing["query"] != query or existing["index"] != [index]:
                raise RuntimeError(f"La règle existante {rule_id} diffère de la définition attendue")
            result = existing if existing["enabled"] else kibana(endpoint, "PATCH", {"rule_id": rule_id, "enabled": True})
        print(json.dumps({"rule_id": rule_id, "uuid": result["id"], "enabled": result["enabled"]}), flush=True)


if __name__ == "__main__":
    activate()
