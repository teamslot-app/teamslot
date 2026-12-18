package ma.teamslot.search.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class SearchModels {
    private SearchModels() {}

    public record Money(long amount, String currency) {}
    public record Venue(UUID venueId, String name, double latitude, double longitude,
                        Money pricePerHour, boolean acceptsOnSitePayment, Instant updatedAt) {}
    public record MatchSnapshot(UUID matchId, long revision, boolean available, UUID venueId,
                                Instant startsAt, int openSpots, int maxPlayers) {}
    public record VenueResult(UUID venueId, String name, double latitude, double longitude, int distanceMeters,
                              Money pricePerHour, boolean acceptsOnSitePayment) {}
    /** latitude et longitude : celles du terrain (déjà publiques), pour placer le match sur la carte. */
    public record OpenMatchResult(UUID matchId, UUID venueId, String venueName, double latitude, double longitude,
                                  Instant startsAt, int openSpots, int maxPlayers, int distanceMeters) {}
    public record Page<T>(List<T> content, int page, int size, long totalElements) {}
    public record Nearby(double lat, double lon, int radius, int page, int size) {
        public double latitudeDelta() { return Math.toDegrees(radius / 6371000.0) + 0.000001; }
        public long offset() { return (long) page * size; }
    }
}
