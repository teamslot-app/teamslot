# Test réseau AKS -> SIEM

Le Job joint Elasticsearch (teamslot-siem, port 9200 côté Tailscale) via le ProxyGroup `siem-egress`.

La NetworkPolicy `probe-egress` autorise le port interne du proxy (10856 lors du test du 15/12). L'opérateur Tailscale l'attribue et il peut changer si le Service `siem-es` est recréé. Avant chaque lancement, relever ce port :

    kubectl get svc -n tailscale -l tailscale.com/parent-resource=siem-es -o jsonpath='{.items[0].spec.ports[0].targetPort}{"\n"}'

S'il diffère de la valeur dans egress.yaml, mettre à jour egress.yaml avant de lancer le Job.
