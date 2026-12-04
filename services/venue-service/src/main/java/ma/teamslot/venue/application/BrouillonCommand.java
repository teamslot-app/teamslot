package ma.teamslot.venue.application;

import java.util.List;
import ma.teamslot.venue.domain.Money;

/**
 * SCRUM-144 : champs du brouillon (schéma VenueApplicationDraft), tous facultatifs.
 * Les longueurs et les bornes sont vérifiées par le contrôleur ; le service vérifie la cohérence.
 */
public record BrouillonCommand(
    String name,
    String description,
    String address,
    Double latitude,
    Double longitude,
    Money pricePerHour,
    Boolean acceptsOnSitePayment,
    List<DossierTerrainView.Equipement> equipment) {}
