package ma.teamslot.venue.adapter.out.persistence;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DossierTerrainPhotoRepository
    extends JpaRepository<DossierTerrainPhotoEntity, UUID> {

  List<DossierTerrainPhotoEntity> findByApplicationIdOrderByPosition(UUID applicationId);

  /** La photo seulement si elle appartient à ce dossier : sinon vide, donc 404. */
  Optional<DossierTerrainPhotoEntity> findByIdAndApplicationId(UUID id, UUID applicationId);
}
