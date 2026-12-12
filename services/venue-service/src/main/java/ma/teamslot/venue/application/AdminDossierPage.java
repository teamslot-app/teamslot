package ma.teamslot.venue.application;

import java.util.List;

/** SCRUM-137 : une page de la liste de l'administrateur (AdminVenueApplicationPage). */
public record AdminDossierPage(List<AdminDossierResume> content, int page, int size, long totalElements) {}
