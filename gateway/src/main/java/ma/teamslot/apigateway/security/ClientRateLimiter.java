package ma.teamslot.apigateway.security;

import java.net.InetSocketAddress;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** Fixed window and trusted reverse-proxy address resolution shared by gateway rate limits. */
final class ClientRateLimiter {
    private final int maxAttempts;
    private final Duration duration;
    private final Clock clock;
    private final Map<String,Window> windows = new ConcurrentHashMap<>();

    ClientRateLimiter(int maxAttempts,Duration duration,Clock clock) {
        this.maxAttempts=maxAttempts;this.duration=duration;this.clock=clock;
    }

    boolean tryAcquire(String client) {
        Instant now=clock.instant();
        if (windows.size()>10000) windows.values().removeIf(w->w.expired(now,duration));
        Window current=windows.compute(client,(key,existing)->
                existing==null || existing.expired(now,duration)?new Window(now):existing);
        return current.attempts.incrementAndGet()<=maxAttempts;
    }

    static String clientKey(InetSocketAddress remote,List<String> forwarded,int trustedProxies) {
        String direct=remote!=null && remote.getAddress()!=null ? remote.getAddress().getHostAddress():"inconnu";
        if (trustedProxies==0 || forwarded==null || forwarded.isEmpty()) return direct;
        List<String> entries=new ArrayList<>();
        for(String header:forwarded) {
            for(String part:header.split(",")) {
                String value=part.trim();
                if(!value.isEmpty()) entries.add(value);
            }
        }
        return entries.size()<trustedProxies?direct:entries.get(entries.size()-trustedProxies);
    }

    private static final class Window {
        private final Instant start;
        private final AtomicInteger attempts=new AtomicInteger();
        Window(Instant start) {this.start=start;}
        boolean expired(Instant now,Duration window) {return !now.isBefore(start.plus(window));}
    }
}
