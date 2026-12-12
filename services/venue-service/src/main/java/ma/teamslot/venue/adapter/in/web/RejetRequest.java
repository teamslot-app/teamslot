package ma.teamslot.venue.adapter.in.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** SCRUM-137 : corps de POST …/{id}/reject (VenueApplicationRejection). Longueur revérifiée après strip. */
public record RejetRequest(@NotBlank @Size(min = 10, max = 500) String motif) {}
