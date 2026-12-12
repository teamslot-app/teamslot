package ma.teamslot.venue.adapter.out.persistence;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DossierTerrainRepository extends JpaRepository<DossierTerrainEntity, UUID> {

  Optional<DossierTerrainEntity> findByOwnerId(UUID ownerId);

  /**
   * Verrouille la ligne jusqu'à la fin de la transaction : deux ajouts de photo simultanés
   * ne peuvent pas dépasser 6 photos ni prendre la même position.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from DossierTerrainEntity d where d.ownerId = :ownerId")
  Optional<DossierTerrainEntity> findForUpdateByOwnerId(@Param("ownerId") UUID ownerId);

  /**
   * SCRUM-137 : verrouille le dossier pendant une décision de l'administrateur. Deux clics « valider »
   * simultanés passent l'un après l'autre : le second voit VALIDE et répond 409, jamais deux terrains.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from DossierTerrainEntity d where d.id = :id")
  Optional<DossierTerrainEntity> findForUpdateById(@Param("id") UUID id);

  /** SCRUM-137 : la file de l'administrateur, du plus ancien envoi au plus récent (index ix_venue_application_status). */
  Page<DossierTerrainEntity> findByStatusOrderBySubmittedAtAscIdAsc(String status, Pageable pageable);
}
