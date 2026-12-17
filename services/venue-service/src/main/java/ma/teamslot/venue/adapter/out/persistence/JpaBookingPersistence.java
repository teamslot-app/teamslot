package ma.teamslot.venue.adapter.out.persistence;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.teamslot.venue.application.BookingPersistence;
import ma.teamslot.venue.application.SlotAlreadyReservedException;
import ma.teamslot.venue.domain.BookingEquipment;
import ma.teamslot.venue.domain.BookingSlot;
import ma.teamslot.venue.domain.BookingVenue;
import ma.teamslot.venue.domain.Money;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JpaBookingPersistence implements BookingPersistence {

  private static final String INSERT_RESERVATION =
      """
      INSERT INTO slot_reservation (id, slot_id, match_id, status, total_amount_cents, currency)
      VALUES (:id, :slotId, :matchId, 'RESERVED', :total, :currency)
      """;

  private static final String INSERT_EQUIPMENT =
      """
      INSERT INTO slot_reservation_equipment (reservation_id, equipment_id)
      VALUES (:reservationId, :equipmentId)
      """;

  private final VenueRepository venues;
  private final SlotRepository slots;
  private final SlotReservationRepository reservations;
  private final EquipmentRepository equipment;
  private final JdbcClient jdbc;

  public JpaBookingPersistence(
      VenueRepository venues,
      SlotRepository slots,
      SlotReservationRepository reservations,
      EquipmentRepository equipment,
      JdbcClient jdbc) {
    this.venues = venues;
    this.slots = slots;
    this.reservations = reservations;
    this.equipment = equipment;
    this.jdbc = jdbc;
  }

  @Override
  public Optional<BookingVenue> venue(UUID id) {
    return venues.findById(id).map(v ->
        new BookingVenue(v.getId(), v.getPricePerHourCents(), v.getCurrency(), v.isAcceptsOnSitePayment()));
  }

  @Override
  public Optional<BookingSlot> slot(UUID id) {
    return slots.findById(id).map(JpaBookingPersistence::mapSlot);
  }

  @Override
  public List<BookingSlot> slotsOfPeriod(UUID venueId, Instant from, Instant to) {
    return slots.findOfPeriod(venueId, from, to).stream().map(JpaBookingPersistence::mapSlot).toList();
  }

  @Override
  public List<UUID> activeSlotIds(List<UUID> slotIds) {
    return reservations.findActiveSlotIds(slotIds);
  }

  @Override
  public List<BookingEquipment> equipment(UUID venueId, List<UUID> ids) {
    return equipment.findByVenueIdAndIdIn(venueId, ids).stream()
        .map(e -> new BookingEquipment(e.getId(), e.getName(), e.getPriceCents())).toList();
  }

  private static BookingSlot mapSlot(SlotEntity slot) {
    return new BookingSlot(slot.getId(), slot.getVenueId(), slot.getStartAt(), slot.getEndAt());
  }

  @Override
  public void reserve(UUID id, UUID slotId, UUID matchId, Money total, List<BookingEquipment> equipment) {
    try {
      jdbc.sql(INSERT_RESERVATION)
          .param("id", id)
          .param("slotId", slotId)
          .param("matchId", matchId)
          .param("total", total.amount())
          .param("currency", total.currency())
          .update();
    } catch (DuplicateKeyException e) {
      throw new SlotAlreadyReservedException(slotId);
    }
    for (BookingEquipment item : equipment) {
      jdbc.sql(INSERT_EQUIPMENT)
          .param("reservationId", id)
          .param("equipmentId", item.id())
          .update();
    }

  }
}
