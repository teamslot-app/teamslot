package ma.teamslot.venue.adapter.in.web;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import ma.teamslot.venue.adapter.in.web.CreateVenueRequest.EquipmentInput;
import ma.teamslot.venue.adapter.in.web.CreateVenueRequest.MoneyInput;
import ma.teamslot.venue.application.BrouillonCommand;
import ma.teamslot.venue.application.DossierTerrainView.Equipement;
import ma.teamslot.venue.domain.Money;

/** Corps de PUT /api/v1/venue-applications/me (schéma VenueApplicationDraft) : tout est facultatif. */
public record BrouillonRequest(
    @Size(min = 1, max = 120) String name,
    @Size(max = 2000) String description,
    @Size(max = 255) String address,
    @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
    @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude,
    @Valid MoneyInput pricePerHour,
    Boolean acceptsOnSitePayment,
    @Size(max = 20) List<@Valid @NotNull EquipmentInput> equipment) {

  BrouillonCommand toCommand() {
    List<Equipement> equipements =
        equipment == null
            ? List.of()
            : equipment.stream()
                .map(e -> new Equipement(e.name(), money(e.extraPrice())))
                .toList();
    return new BrouillonCommand(
        name,
        description,
        address,
        latitude,
        longitude,
        pricePerHour == null ? null : money(pricePerHour),
        acceptsOnSitePayment,
        equipements);
  }

  private static Money money(MoneyInput m) {
    return new Money(m.amount(), m.currency());
  }
}
