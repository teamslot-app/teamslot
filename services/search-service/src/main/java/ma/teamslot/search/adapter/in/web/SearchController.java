package ma.teamslot.search.adapter.in.web;

import java.time.LocalDate;
import java.util.concurrent.TimeUnit;
import ma.teamslot.search.application.SearchService;
import ma.teamslot.search.domain.SearchModels.*;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/search")
public class SearchController {
    private static final CacheControl CACHE = CacheControl.maxAge(30, TimeUnit.SECONDS).cachePublic();
    private final SearchService search;

    public SearchController(SearchService search) { this.search = search; }

    @GetMapping("/venues")
    public ResponseEntity<Page<VenueResult>> venues(@RequestParam double lat,@RequestParam double lon,
            @RequestParam(defaultValue="5000") int radius,@RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="20") int size) {
        return ResponseEntity.ok().cacheControl(CACHE).body(search.venues(lat,lon,radius,page,size));
    }

    @GetMapping("/matches/open")
    public ResponseEntity<Page<OpenMatchResult>> matches(@RequestParam double lat,@RequestParam double lon,
            @RequestParam(defaultValue="5000") int radius,@RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="20") int size,@RequestParam(required=false) LocalDate date) {
        return ResponseEntity.ok().cacheControl(CACHE).body(search.matches(lat,lon,radius,page,size,date));
    }
}
