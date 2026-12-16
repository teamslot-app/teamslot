local http_loggers = {
    ["identity-service"] = "ma.teamslot.identity.adapter.in.web.CorrelationIdFilter",
    ["match-service"] = "ma.teamslot.match.adapter.in.web.CorrelationIdFilter",
    ["notification-service"] = "ma.teamslot.notification.adapter.in.web.CorrelationIdFilter",
    ["payment-service"] = "ma.teamslot.payment.adapter.in.web.CorrelationIdFilter",
}

local venue_events = {
    {"^Admin %S+ consulte le dossier ", "dossier_consulte"},
    {"^Admin %S+ valide le dossier ", "dossier_valide"},
    {"^Admin %S+ refuse le dossier ", "dossier_refuse"},
    {"^Admin %S+ a tenté de juger son propre dossier ", "auto_jugement_refuse"},
}

local http_methods = {GET = true, POST = true, PUT = true, PATCH = true, DELETE = true,
    HEAD = true, OPTIONS = true}

local phases = {Running = true, Terminating = true, Succeeded = true, Failed = true, Error = true}

local function event(timestamp, service, app)
    return 2, timestamp, {
        ["@timestamp"] = os.date("!%Y-%m-%dT%H:%M:%SZ", timestamp.sec),
        service = {name = service},
        app = app,
    }
end

function service_event(tag, timestamp, record)
    local service = tag:match("%.pods%.staging_([a-z%-]+%-service)%-")
    local message = record.message
    if type(message) ~= "string" then
        return -1, timestamp, record
    end

    if service == "venue-service"
        and record.logger_name == "ma.teamslot.venue.application.AdministrationDossiersService" then
        for _, definition in ipairs(venue_events) do
            if message:match(definition[1]) then
                return event(timestamp, service, {evenement = definition[2]})
            end
        end
    elseif service and http_loggers[service] and record.logger_name == http_loggers[service] then
        local method, path, status = message:match("^([A-Z]+) (/[^%s]*) %-> (%d%d%d)$")
        status = tonumber(status)
        if http_methods[method] and status and status >= 200 and status <= 599
            and not path:match("^/actuator") then
            return event(timestamp, service, {evenement = "requete_http", methode = method, statut = status})
        end
    end

    return -1, timestamp, record
end

function argocd_event(tag, timestamp, record)
    if type(record.msg) ~= "string" then
        return -1, timestamp, record
    end
    local app, phase = record.msg:match("^updated '([%w%-%/]+)' operation %(phase: (%a+)%)$")
    if (app == "teamslot-staging" or app == "argocd/teamslot-staging") and phases[phase] then
        return event(timestamp, "argocd", {
            evenement = "synchronisation",
            application = "teamslot-staging",
            phase = phase,
        })
    end
    return -1, timestamp, record
end
