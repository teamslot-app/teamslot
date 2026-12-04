package ma.teamslot.venue.adapter.out.persistence;

import jakarta.persistence.LockModeType;
import java.util.Optional;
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
}
