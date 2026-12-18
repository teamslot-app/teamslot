package ma.teamslot.team.adapter.in.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;
import ma.teamslot.team.application.TeamService;
import ma.teamslot.team.domain.Invitation;
import ma.teamslot.team.domain.Team;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class TeamController {
  private final TeamService teams;
  public TeamController(TeamService teams) { this.teams = teams; }

  @GetMapping("/teams")
  public ResponseEntity<List<Team>> mine(@AuthenticationPrincipal Jwt jwt) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(teams.mine(actor(jwt)));
  }

  @GetMapping("/invitations")
  public ResponseEntity<List<Invitation>> pending(@AuthenticationPrincipal Jwt jwt) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(teams.pending(actor(jwt)));
  }

  @PostMapping("/teams")
  @ResponseStatus(HttpStatus.CREATED)
  public Team create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateTeam request) {
    return teams.create(actor(jwt),request.name(),request.bio(),request.city());
  }

  @GetMapping("/teams/{id}")
  public Team get(@PathVariable UUID id) { return teams.get(id); }

  @PostMapping("/teams/{id}/invitations")
  @ResponseStatus(HttpStatus.CREATED)
  public Invitation invite(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody User request) {
    return teams.invite(actor(jwt),id,request.userId());
  }

  @PostMapping("/teams/{id}/join-requests")
  @ResponseStatus(HttpStatus.CREATED)
  public Invitation requestJoin(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return teams.requestToJoin(actor(jwt),id);
  }

  @PostMapping("/invitations/{id}/accept")
  public Team accept(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return teams.accept(actor(jwt),id);
  }

  @PostMapping("/invitations/{id}/decline")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void decline(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    teams.decline(actor(jwt),id);
  }

  @PostMapping("/teams/{id}/captain")
  public Team changeCaptain(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody User request) {
    return teams.changeCaptain(actor(jwt),id,request.userId());
  }

  @PostMapping("/teams/{id}/leave")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void leave(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    teams.leave(actor(jwt),id);
  }

  private static UUID actor(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }

  public record CreateTeam(@NotBlank @Size(min=2,max=60) String name, @Size(max=280) String bio, @Size(max=60) String city) {}
  public record User(@NotNull UUID userId) {}
}
