package ma.teamslot.venue.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import ma.teamslot.venue.domain.BookingEquipment;
import ma.teamslot.venue.domain.BookingSlot;
import ma.teamslot.venue.domain.BookingVenue;
import ma.teamslot.venue.domain.Money;
import ma.teamslot.venue.domain.PriceCalculator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class SlotService {

  /** La date demandée est une journée locale du terrain. */
  static final ZoneId VENUE_ZONE = ZoneId.of("Africa/Casablanca");

  private final BookingPersistence persistence;
  private final Clock clock;
  private final PriceCalculator priceCalculator = new PriceCalculator();

  public SlotService(BookingPersistence persistence, Clock clock) {
    this.persistence = persistence;
    this.clock = clock;
  }

  public List<SlotView> slotsOfDay(UUID venueId, LocalDate date) {
    BookingVenue venue = findVenue(venueId);
    Instant from = date.atStartOfDay(VENUE_ZONE).toInstant();
    Instant to = date.plusDays(1).atStartOfDay(VENUE_ZONE).toInstant();

    List<BookingSlot> found = persistence.slotsOfPeriod(venueId, from, to);
    if (found.isEmpty()) {
      return List.of();
    }
    Set<UUID> taken =
        Set.copyOf(
            persistence.activeSlotIds(found.stream().map(BookingSlot::id).toList()));
    Money price = new Money(venue.pricePerHourCents(), venue.currency());
    Instant now = clock.instant();

    return found.stream()
        .map(
            slot ->
                new SlotView(
                    slot.id(),
                    slot.startAt(),
                    slot.endAt(),
                    !taken.contains(slot.id()) && slot.startAt().isAfter(now),
                    price))
        .toList();
  }

  public PriceView price(UUID venueId, UUID slotId, List<UUID> equipmentIds) {
    BookingVenue venue = findVenue(venueId);
    BookingSlot slot =
        persistence
            .slot(slotId)
            .filter(s -> s.venueId().equals(venueId))
            .orElseThrow(() -> new NotFoundException("Créneau inconnu pour ce terrain"));

    List<UUID> ids = equipmentIds == null ? List.of() : equipmentIds.stream().distinct().toList();
    List<BookingEquipment> chosen =
        ids.isEmpty() ? List.of() : persistence.equipment(venueId, ids);
    if (chosen.size() != ids.size()) {
      throw new NotFoundException("Équipement inconnu pour ce terrain");
    }

    Money base = new Money(venue.pricePerHourCents(), venue.currency());
    List<Money> supplements =
        chosen.stream().map(e -> new Money(e.priceCents(), venue.currency())).toList();
    PriceCalculator.Breakdown breakdown = priceCalculator.breakdown(base, supplements);

    return new PriceView(
        slot.id(), breakdown.base(), breakdown.equipmentTotal(), breakdown.total());
  }

  private BookingVenue findVenue(UUID venueId) {
    return persistence.venue(venueId).orElseThrow(() -> new NotFoundException("Terrain inconnu"));
  }
}
