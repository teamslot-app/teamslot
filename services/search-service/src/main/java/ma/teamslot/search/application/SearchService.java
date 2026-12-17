package ma.teamslot.search.application;

import java.time.*;
import ma.teamslot.search.domain.SearchModels.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SearchService {
    private static final ZoneId ZONE = ZoneId.of("Africa/Casablanca");
    private final NearbySearch index;
    private final Clock clock;

    public SearchService(NearbySearch index) {
        this.index = index;
        this.clock = Clock.systemUTC();
    }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Page<VenueResult> venues(double lat,double lon,int radius,int page,int size) {
        return index.venues(query(lat,lon,radius,page,size));
    }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Page<OpenMatchResult> matches(double lat,double lon,int radius,int page,int size,LocalDate date) {
        Nearby nearby = query(lat,lon,radius,page,size);
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now,ZONE);
        if (date != null && (date.isBefore(today) || date.isAfter(today.plusDays(30))))
            throw new IllegalArgumentException("La date doit être dans les trente prochains jours.");
        Instant from = date == null || date.equals(today) ? now : date.atStartOfDay(ZONE).toInstant();
        Instant until = (date == null ? today.plusDays(7) : date.plusDays(1)).atStartOfDay(ZONE).toInstant();
        return index.matches(nearby,from,until);
    }

    private static Nearby query(double lat,double lon,int radius,int page,int size) {
        if (!Double.isFinite(lat) || !Double.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180)
            throw new IllegalArgumentException("Position invalide.");
        if (radius < 1 || radius > 20000 || page < 0 || size < 1 || size > 50)
            throw new IllegalArgumentException("Rayon, page ou taille hors limites.");
        return new Nearby(lat,lon,radius,page,size);
    }
}
