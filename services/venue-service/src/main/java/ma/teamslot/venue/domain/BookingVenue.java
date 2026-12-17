package ma.teamslot.venue.domain;

import java.util.UUID;

public record BookingVenue(UUID id, long pricePerHourCents, String currency, boolean acceptsOnSitePayment) {}
