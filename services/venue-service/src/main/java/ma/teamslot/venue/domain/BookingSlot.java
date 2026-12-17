package ma.teamslot.venue.domain;

import java.time.Instant;
import java.util.UUID;

public record BookingSlot(UUID id, UUID venueId, Instant startAt, Instant endAt) {}
