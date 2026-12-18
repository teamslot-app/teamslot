package ma.teamslot.venue.application;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import ma.teamslot.venue.application.ReservationView.EquipmentView;
import ma.teamslot.venue.domain.BookingEquipment;
import ma.teamslot.venue.domain.BookingSlot;
import ma.teamslot.venue.domain.BookingVenue;
import ma.teamslot.venue.domain.Money;
import ma.teamslot.venue.domain.PriceCalculator;
import ma.teamslot.events.Outbox;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReservationService {

  private static final String RESERVED = "RESERVED";

  private final BookingPersistence persistence;
  private final Outbox outbox;
  private final Clock clock;
  private final PriceCalculator priceCalculator = new PriceCalculator();

  public ReservationService(BookingPersistence persistence, Outbox outbox, Clock clock) {
    this.persistence = persistence;
    this.outbox = outbox;
    this.clock = clock;
  }

  /**
   * Pas de « le créneau est-il libre ? » avant d'insérer : deux requêtes simultanées passeraient
   * toutes les deux. C'est l'index unique partiel sur les réservations RESERVED qui garantit
   * l'unicité : la seconde insertion échoue, et on la traduit en 409.
   */
  @Transactional
  public ReservationView reserve(UUID slotId, UUID matchId, List<UUID> equipmentIds) {
    BookingSlot slot =
        persistence.slot(slotId).orElseThrow(() -> new NotFoundException("Créneau inconnu"));
    if (!slot.startAt().isAfter(clock.instant())) {
      throw new SlotAlreadyStartedException(slotId);
    }
    BookingVenue venue =
        persistence
            .venue(slot.venueId())
            .orElseThrow(() -> new NotFoundException("Terrain inconnu"));

    List<UUID> ids = equipmentIds == null ? List.of() : equipmentIds.stream().distinct().toList();
    List<BookingEquipment> chosen =
        ids.isEmpty() ? List.of() : persistence.equipment(venue.id(), ids);
    if (chosen.size() != ids.size()) {
      throw new NotFoundException("Équipement inconnu pour ce terrain");
    }

    Money base = new Money(venue.pricePerHourCents(), venue.currency());
    List<Money> supplements =
        chosen.stream().map(e -> new Money(e.priceCents(), venue.currency())).toList();
    Money total = priceCalculator.total(base, supplements);

    UUID reservationId = UUID.randomUUID();
    persistence.reserve(reservationId, slotId, matchId, total, chosen);

    outbox.record(
        venue.id(),
        "slot.reserved",
        new SlotReservedData(
            venue.id(),
            slotId,
            matchId,
            slot.startAt(),
            slot.endAt(),
            total.amount(),
            total.currency()));

    List<EquipmentView> equipmentViews =
        chosen.stream()
            .map(
                e ->
                    new EquipmentView(
                        e.id(), e.name(), new Money(e.priceCents(), venue.currency())))
            .toList();
    return new ReservationView(
        slotId,
        matchId,
        venue.id(),
        equipmentViews,
        total,
        venue.acceptsOnSitePayment(),
        RESERVED,
        slot.startAt(),
        slot.endAt());
  }
}
