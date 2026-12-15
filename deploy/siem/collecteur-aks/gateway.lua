function gateway_security_event(tag, timestamp, record)
    local status = record.statut
    local client = record.client
    if record.evenement ~= "acces_refuse"
        or record.logger_name ~= "ma.teamslot.apigateway.security.SecurityEventLogFilter"
        or (status ~= 401 and status ~= 403 and status ~= 429)
        or type(client) ~= "string" or #client ~= 8 or not client:match("^[0-9a-f]+$") then
        return -1, timestamp, record
    end

    local route = record.chemin == "/api/v1/auth/login" and "/api/v1/auth/login" or "other"
    return 2, timestamp, {
        ["@timestamp"] = os.date("!%Y-%m-%dT%H:%M:%SZ", timestamp.sec),
        service = {name = "gateway"},
        app = {evenement = "acces_refuse", statut = status, chemin = route, client = client}
    }
end
