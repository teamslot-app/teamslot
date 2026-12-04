package ma.teamslot.venue.adapter.in.web;

import jakarta.validation.Valid;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.UUID;
import ma.teamslot.venue.application.DossierTerrainService;
import ma.teamslot.venue.application.DossierTerrainView;
import ma.teamslot.venue.application.ForbiddenException;
import ma.teamslot.venue.application.InvalidRequestException;
import ma.teamslot.venue.application.StockageFichiers.LienTemporaire;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * SCRUM-144 : le dossier de terrain du compte connecté. Toutes les routes sont en /me :
 * le propriétaire est le sub du JWT vérifié, jamais un identifiant de l'URL.
 */
@RestController
@RequestMapping("/api/v1/venue-applications/me")
public class DossierTerrainController {

  private final DossierTerrainService service;

  public DossierTerrainController(DossierTerrainService service) {
    this.service = service;
  }

  @GetMapping
  public DossierTerrainView monDossier(@AuthenticationPrincipal Jwt jwt) {
    return service.monDossier(callerId(jwt));
  }

  @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
  public DossierTerrainView enregistrer(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody BrouillonRequest request) {
    return service.enregistrerBrouillon(callerId(jwt), request.toCommand());
  }

  @PostMapping(path = "/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<DossierTerrainView.Photo> ajouterPhoto(
      @AuthenticationPrincipal Jwt jwt, @RequestPart("file") MultipartFile file) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(service.ajouterPhoto(callerId(jwt), octets(file)));
  }

  @DeleteMapping("/photos/{photoId}")
  public ResponseEntity<Void> supprimerPhoto(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID photoId) {
    service.supprimerPhoto(callerId(jwt), photoId);
    return ResponseEntity.noContent().build();
  }

  @PutMapping(path = "/patente", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public DossierTerrainView.Patente deposerPatente(
      @AuthenticationPrincipal Jwt jwt, @RequestPart("file") MultipartFile file) {
    return service.deposerPatente(callerId(jwt), octets(file));
  }

  @GetMapping("/patente")
  public LienTemporaire lienPatente(@AuthenticationPrincipal Jwt jwt) {
    return service.lienPatente(callerId(jwt));
  }

  @PostMapping("/submit")
  public DossierTerrainView envoyer(@AuthenticationPrincipal Jwt jwt) {
    return service.envoyer(callerId(jwt));
  }

  /** On ne lit que les octets : ni le nom du fichier ni son Content-Type ne sont utilisés. */
  private static byte[] octets(MultipartFile file) {
    if (file == null || file.isEmpty()) {
      throw new InvalidRequestException("Fichier vide.");
    }
    try {
      return file.getBytes();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private static UUID callerId(Jwt jwt) {
    try {
      return UUID.fromString(jwt.getSubject());
    } catch (IllegalArgumentException | NullPointerException e) {
      throw new ForbiddenException("Jeton sans identité valide.");
    }
  }
}
