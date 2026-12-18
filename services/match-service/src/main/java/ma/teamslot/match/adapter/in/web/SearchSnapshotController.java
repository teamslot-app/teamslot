package ma.teamslot.match.adapter.in.web;

import java.util.UUID;
import ma.teamslot.match.application.MatchRepository;
import ma.teamslot.match.application.SearchSnapshot;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** Internal route used by search-service. Never returns player or owner identifiers. */
@RestController
public class SearchSnapshotController {
    private final MatchRepository matches;

    public SearchSnapshotController(MatchRepository matches) {
        this.matches = matches;
    }

    @GetMapping("/internal/search/matches/{id}")
    public ResponseEntity<SearchSnapshot> snapshot(@PathVariable UUID id) {
        return matches.searchSnapshot(id)
                .map(snapshot -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(snapshot))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
