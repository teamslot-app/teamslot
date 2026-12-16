"""Crée le modèle d'audit, sa rétention et le droit d'écriture local de Filebeat."""

import base64
import json
import os
import pathlib
import ssl
import urllib.request


def es(path, method, body, state):
    credentials = b"elastic:" + (state / "elastic-password").read_bytes().strip()
    headers = {"Authorization": "Basic " + base64.b64encode(credentials).decode(),
               "Content-Type": "application/json"}
    request = urllib.request.Request("https://localhost:9200" + path, json.dumps(body).encode(), headers, method=method)
    context = ssl.create_default_context(cafile=str(state / "tls/ca.crt"))
    with urllib.request.urlopen(request, context=context, timeout=15) as response:
        return json.load(response)


def prepare():
    state = pathlib.Path.home() / ".local/state/teamslot-siem"
    policy = "teamslot-audit-staging-7j"
    pattern = "teamslot-audit-staging-*"
    es("/_ilm/policy/" + policy, "PUT", {
        "policy": {"phases": {"delete": {"min_age": "7d", "actions": {"delete": {}}}}},
    }, state)
    fields = {field: {"type": "keyword"} for field in (
        "kubernetes.audit.user.username", "kubernetes.audit.verb", "kubernetes.audit.stage",
        "kubernetes.audit.objectRef.namespace", "kubernetes.audit.objectRef.resource",
        "kubernetes.audit.objectRef.subresource",
    )}
    es("/_index_template/teamslot-audit-staging", "PUT", {
        "index_patterns": [pattern], "priority": 215, "template": {
            "settings": {"number_of_replicas": 0, "index.lifecycle.name": policy},
            "mappings": {"dynamic": False, "properties": {"@timestamp": {"type": "date"}} | fields},
        },
    }, state)
    auth_file = state / "audit/filebeat.env"
    if not auth_file.exists():
        key = es("/_security/api_key", "POST", {
            "name": "teamslot-audit-staging-filebeat",
            "role_descriptors": {"audit_writer": {
                "cluster": ["monitor"],
                "indices": [{"names": [pattern], "privileges": ["auto_configure", "create_doc", "index"]}],
            }},
        }, state)
        fd = os.open(auth_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w") as stream:
            stream.write("AUDIT_ES_API_KEY=" + key["id"] + ":" + key["api_key"] + "\n")


if __name__ == "__main__":
    prepare()
