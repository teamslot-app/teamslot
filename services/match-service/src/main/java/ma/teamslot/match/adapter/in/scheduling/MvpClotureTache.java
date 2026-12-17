package ma.teamslot.match.adapter.in.scheduling;

import ma.teamslot.match.application.MvpService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * SCRUM-165 : clôt les votes du MVP terminés et publie match.mvp_elected. Plusieurs instances peuvent tourner :
 * chaque clôture verrouille le match et vérifie mvpElected, donc un vote n'est jamais clos deux fois.
 */
@Component
@ConditionalOnProperty(name = "teamslot.match.mvp.cloture.enabled", havingValue = "true", matchIfMissing = true)
public class MvpClotureTache {

    private static final Logger LOG = LoggerFactory.getLogger(MvpClotureTache.class);

    private final MvpService mvp;

    public MvpClotureTache(MvpService mvp) {
        this.mvp = mvp;
    }

    @Scheduled(fixedDelayString = "${teamslot.match.mvp.cloture.delai-ms:300000}", initialDelay = 60000)
    public void clore() {
        int clos = mvp.cloreLesVotes();
        if (clos > 0) {
            LOG.info("Votes MVP clos : {}", clos);
        }
    }
}
