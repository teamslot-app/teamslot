package ma.teamslot.apigateway.security;

import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

/**
 * SCRUM-159 — journal des accès refusés, lu par le SIEM (Fluent Bit vers Elasticsearch).
 *
 * Une ligne JSON par réponse 401, 403 ou 429 sur /api/**, que le refus vienne de la passerelle
 * (jeton absent ou invalide, limite de connexion) ou d'un service (mauvais mot de passe, ressource
 * d'un autre compte). Les règles de détection comptent ces lignes par client.
 *
 * Données personnelles (SCRUM-149) : jamais d'adresse IP, de jeton, de mot de passe ni de corps de
 * requête. Le client est l'empreinte HMAC déjà utilisée par {@link LoginRateLimitFilter} (même clé,
 * donc même empreinte dans les deux journaux). Seule la route de connexion est
 * conservée telle quelle, sans identifiant de ressource ni chaîne de requête.
 */
@Component
@Order(-300) // avant la limite de connexion (-200) : on voit aussi ses 429
public class SecurityEventLogFilter implements WebFilter {

    private static final Logger log = LoggerFactory.getLogger(SecurityEventLogFilter.class);
    private static final Set<Integer> STATUTS_JOURNALISES = Set.of(401, 403, 429);

    private final LoginRateLimitFilter identification;

    public SecurityEventLogFilter(LoginRateLimitFilter identification) {
        this.identification = identification;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        String chemin = exchange.getRequest().getPath().pathWithinApplication().value();
        if (!chemin.startsWith("/api/")) {
            return chain.filter(exchange);
        }
        // Avant l'envoi de la réponse, et non après (doFinally) : le statut est déjà fixé, et la ligne est écrite
        // avant que le client ne reçoive le refus. Avec doFinally, elle pouvait arriver après (tests instables).
        exchange.getResponse().beforeCommit(() -> {
            journaliser(exchange, chemin);
            return Mono.empty();
        });
        return chain.filter(exchange);
    }

    private void journaliser(ServerWebExchange exchange, String chemin) {
        HttpStatusCode statut = exchange.getResponse().getStatusCode();
        if (statut == null || !STATUTS_JOURNALISES.contains(statut.value())) {
            return;
        }
        ServerHttpRequest requete = exchange.getRequest();
        String client = identification.clientKey(requete.getRemoteAddress(),
                requete.getHeaders().getValuesAsList("X-Forwarded-For"));
        String route = LoginRateLimitFilter.LOGIN_PATH.equals(chemin) ? LoginRateLimitFilter.LOGIN_PATH : "other";
        log.atWarn()
                .setMessage("Accès refusé")
                .addKeyValue("evenement", "acces_refuse")
                .addKeyValue("statut", statut.value())
                .addKeyValue("methode", requete.getMethod().name())
                .addKeyValue("chemin", route)
                .addKeyValue("client", identification.empreinte(client))
                .log();
    }
}
