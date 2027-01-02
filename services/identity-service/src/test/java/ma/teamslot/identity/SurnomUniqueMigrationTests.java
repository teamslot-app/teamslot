package ma.teamslot.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

/** V10 sur une base qui a déjà des doublons : le plus ancien garde son surnom, personne n'est supprimé. */
class SurnomUniqueMigrationTests {

    private static final String URL = "jdbc:tc:mysql:8.4:///doublons?TC_DAEMON=true";

    @Test
    void le_plus_ancien_garde_son_surnom_les_autres_recoivent_une_fin_unique() throws Exception {
        Flyway.configure().dataSource(URL, "test", "test").locations("classpath:db/identity").target("9").load().migrate();
        try (Connection c = DriverManager.getConnection(URL, "test", "test"); Statement s = c.createStatement()) {
            String long40 = "x".repeat(40);
            s.executeUpdate(compte("aaaaaa", 1, "Laila") + "," + ligne("bbbbbb", 2, "laila") + "," + ligne("cccccc", 3, "Laïla")
                    + "," + ligne("dddddd", 1, "Sara") + "," + ligne("eeeeee", 1, long40) + "," + ligne("ffffff", 2, long40));

            Flyway.configure().dataSource(URL, "test", "test").locations("classpath:db/identity").load().migrate();

            assertThat(surnoms(s)).containsExactly("Laila", "laila bbbbbb", "Laïla cccccc", "Sara", long40,
                    "x".repeat(33) + " ffffff");
            assertThatThrownBy(() -> s.executeUpdate(compte("999999", 9, "SARA"))).isInstanceOf(SQLException.class)
                    .hasMessageContaining("uk_app_user_display_name");
        }
    }

    private static String compte(String id, int jour, String surnom) {
        return "INSERT INTO app_user (id, phone, password_hash, display_name, platform_role, created_at) VALUES "
                + ligne(id, jour, surnom);
    }

    private static String ligne(String id, int jour, String surnom) {
        return "(UNHEX('" + id + "00000000000000000000000000'), '+212" + id + "', 'h', '" + surnom
                + "', 'PLAYER', '2026-11-0" + jour + " 10:00:00')";
    }

    private static List<String> surnoms(Statement s) throws SQLException {
        List<String> noms = new ArrayList<>();
        try (ResultSet r = s.executeQuery("SELECT display_name FROM app_user ORDER BY id")) {
            while (r.next()) {
                noms.add(r.getString(1));
            }
        }
        return noms;
    }
}
