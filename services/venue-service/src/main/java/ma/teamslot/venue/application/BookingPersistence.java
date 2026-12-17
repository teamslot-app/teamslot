package ma.teamslot.venue.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.venue.domain.BookingEquipment;
import ma.teamslot.venue.domain.BookingSlot;
import ma.teamslot.venue.domain.BookingVenue;
import ma.teamslot.venue.domain.Money;

/** Port de lecture et d'écriture des créneaux et réservations. */
public interface BookingPersistence {
  Optional<BookingVenue> venue(UUID id);

  Optional<BookingSlot> slot(UUID id);

  List<BookingSlot> slotsOfPeriod(UUID venueId, Instant from, Instant to);

  List<UUID> activeSlotIds(List<UUID> slotIds);

  List<BookingEquipment> equipment(UUID venueId, List<UUID> ids);

  void reserve(UUID id, UUID slotId, UUID matchId, Money total, List<BookingEquipment> equipment);
}
