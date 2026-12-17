package ma.teamslot.search.application;

import java.time.Instant;
import java.util.UUID;
import ma.teamslot.search.domain.SearchModels.*;

public interface NearbySearch {
    Page<VenueResult> venues(Nearby query);
    Page<OpenMatchResult> matches(Nearby query, Instant from, Instant until);
    void project(Venue venue);
    void project(MatchSnapshot match);
    void remove(UUID matchId);
}
