package ma.teamslot.identity.adapter.out.persistence;

import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PasswordResetRepository extends JpaRepository<PasswordResetEntity, UUID> {

    /** Verrou de ligne : deux essais simultanés ne peuvent pas compter pour un seul. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from PasswordResetEntity v where v.userId = :userId")
    Optional<PasswordResetEntity> findForUpdate(@Param("userId") UUID userId);
}
