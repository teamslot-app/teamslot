package ma.teamslot.venue.adapter.in.web;

import jakarta.validation.Valid;
import java.util.UUID;
import ma.teamslot.venue.application.AdminDossierPage;
import ma.teamslot.venue.application.AdminDossierView;
import ma.teamslot.venue.application.AdministrationDossiersService;
import ma.teamslot.venue.application.DossierTerrainView;
import ma.teamslot.venue.application.ForbiddenException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * SCRUM-137 : les routes de l'administrateur (contrat venue.yaml 1.2.0, tag admin-venue-applications).
 * Identité (sub) et rôle (claim role) viennent du JWT vérifié, jamais de la requête.
 */
@RestController
@RequestMapping("/api/v1/admin/venue-applications")
public class AdministrationDossiersController {

  private final AdministrationDossiersService service;

  public AdministrationDossiersController(AdministrationDossiersService service) {
    this.service = service;
  }

  @GetMapping
  public AdminDossierPage lister(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) String status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return service.lister(role(jwt), status, page, size);
  }

  @GetMapping("/{id}")
  public AdminDossierView consulter(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.consulter(adminId(jwt), role(jwt), id);
  }

  @PostMapping("/{id}/approve")
  public DossierTerrainView valider(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.valider(adminId(jwt), role(jwt), id);
  }

  @PostMapping("/{id}/reject")
  public DossierTerrainView refuser(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody RejetRequest corps) {
    return service.refuser(adminId(jwt), role(jwt), id, corps.motif());
  }

  private static String role(Jwt jwt) {
    return jwt.getClaimAsString("role");
  }

  private static UUID adminId(Jwt jwt) {
    try {
      return UUID.fromString(jwt.getSubject());
    } catch (IllegalArgumentException | NullPointerException e) {
      throw new ForbiddenException("Jeton sans identité valide.");
    }
  }
}
