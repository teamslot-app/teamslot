#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$HOME/teamslot-elk/filebeat-audit"
state="$HOME/.local/state/teamslot-siem"
audit="$state/audit"
image=docker.elastic.co/beats/filebeat:8.19.26@sha256:7d9b0979b1bedd5eed08c0f36495d2a6cb718b8d7941633f8ea00fb5e108ce46
mkdir -p "$audit/bin" "$audit/inbox" "$audit/filebeat"

if [[ ! -x "$audit/bin/azcopy" ]]; then
    scratch=$(mktemp -d)
    trap 'rm -rf -- "$scratch"' EXIT
    curl --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --max-time 60 \
        https://aka.ms/downloadazcopy-v10-linux -o "$scratch/azcopy.tgz"
    tar -xzf "$scratch/azcopy.tgz" -C "$scratch" --strip-components=1 --wildcards 'azcopy_linux_amd64_*/azcopy'
    install -m 700 "$scratch/azcopy" "$audit/bin/azcopy"
fi

python3 preparer-elasticsearch.py
if ! sudo -n docker container inspect teamslot-siem-filebeat-audit >/dev/null 2>&1; then
    sudo -n docker run -d --name teamslot-siem-filebeat-audit --restart unless-stopped \
        --user "$(id -u):$(id -g)" --network host --cap-drop ALL --security-opt no-new-privileges \
        --read-only --tmpfs /tmp --memory 192m --cpus 0.25 --env-file "$audit/filebeat.env" \
        --mount "type=bind,src=$PWD/filebeat.yml,dst=/usr/share/filebeat/filebeat.yml,readonly" \
        --mount "type=bind,src=$audit/inbox,dst=/audit/inbox,readonly" \
        --mount "type=bind,src=$state/tls/ca.crt,dst=/audit/ca.crt,readonly" \
        --mount "type=bind,src=$audit/filebeat,dst=/usr/share/filebeat/data" "$image" -e
else
    sudo -n docker start teamslot-siem-filebeat-audit
fi

sudo -n systemd-analyze verify teamslot-audit.service teamslot-audit.timer
sudo -n install -m 644 teamslot-audit.service teamslot-audit.timer /etc/systemd/system/
sudo -n systemctl daemon-reload
sudo -n systemctl enable --now teamslot-audit.timer
sudo -n systemctl start teamslot-audit.service

python3 activer-regles.py
