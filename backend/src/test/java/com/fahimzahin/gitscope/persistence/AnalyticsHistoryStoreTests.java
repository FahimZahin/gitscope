package com.fahimzahin.gitscope.persistence;

import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import java.util.concurrent.ThreadLocalRandom;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

class AnalyticsHistoryStoreTests {
    private AnalyticsSnapshot snapshot(String username, String timestamp, int followers) {
        return new AnalyticsSnapshot(username, timestamp.substring(0, 10), timestamp, followers, 0, 2, 0, null, null);
    }

    @Test
    void isolatesOwnersUpdatesSameDayPreservesLatestAndBoundsHistory() throws Exception {
        String url = System.getenv("GITSCOPE_TEST_DATABASE_URL");
        assumeTrue(url != null && !url.isBlank(), "Set the separate PostgreSQL test URL.");
        String user = System.getenv().getOrDefault("GITSCOPE_DATABASE_USER", "gitscope");
        String password = System.getenv().getOrDefault("GITSCOPE_DATABASE_PASSWORD", "");
        long first = ThreadLocalRandom.current().nextLong(1_000_000_000L, Long.MAX_VALUE - 1);
        long second = first + 1;
        var accounts = new AccountStore(url, user, password);
        accounts.initialize();
        var history = new AnalyticsHistoryStore(accounts);
        try {
            accounts.recordLogin(first, ProfileSnapshot.create("first", "First", null));
            accounts.recordLogin(second, ProfileSnapshot.create("second", "Second", null));
            history.save(first, snapshot("Octocat", "2026-12-25T01:00:00Z", 2));
            history.save(first, snapshot("OCTOCAT", "2026-12-25T02:00:00Z", 3));
            history.save(first, snapshot("octocat", "2026-12-25T01:30:00Z", 1));
            var before = history.get(first, "octocat");
            assertEquals(1, before.snapshots().size());
            assertEquals(3, before.snapshots().getFirst().followers());
            assertNull(before.snapshots().getFirst().totalStars());
            assertTrue(history.get(second, "octocat").snapshots().isEmpty());
            history.save(second, snapshot("octocat", "2026-12-25T01:00:00Z", 7));

            // Seed 365 earlier days efficiently; the next capture must retain only the newest 365.
            try (var connection = DriverManager.getConnection(url, user, password);
                 var seed = connection.prepareStatement("""
                    INSERT INTO gitscope_analytics_history
                       (owner_id, username_key, username, snapshot_day, captured_at,
                        followers, following, public_repos, public_gists)
                    SELECT ?, 'octocat', 'octocat', d::date, d AT TIME ZONE 'UTC', 0, 0, 0, 0
                    FROM generate_series(timestamp '2025-12-25', timestamp '2026-12-24', interval '1 day') AS days(d)
                    """)) {
                seed.setLong(1, first);
                seed.executeUpdate();
            }
            history.save(first, snapshot("octocat", "2026-12-26T01:00:00Z", 4));
            var after = new AnalyticsHistoryStore(new AccountStore(url, user, password)).get(first, "octocat");
            assertEquals(365, after.snapshots().size());
            assertEquals("2026-12-26", after.snapshots().getLast().day());
            for (int n = 1; n < 20; n++) history.save(first, snapshot("user-" + n, "2026-12-26T01:00:00Z", 1));
            assertEquals(409, assertThrows(DatabaseException.class, () ->
                    history.save(first, snapshot("excess", "2026-12-26T01:00:00Z", 1))).status());
            var existingAtLimit = history.save(first, snapshot("OCTOCAT", "2026-12-26T02:00:00Z", 9));
            assertEquals(20, existingAtLimit.trackedUsers().size());
            assertEquals(9, existingAtLimit.snapshots().getLast().followers());
            assertTrue(history.delete(first, "octocat").snapshots().isEmpty());
            assertEquals(7, history.get(second, "octocat").snapshots().getFirst().followers());
            assertEquals(19, history.get(first, "octocat").trackedUsers().size());
        } finally {
            try (var connection = DriverManager.getConnection(url, user, password);
                 var delete = connection.prepareStatement("DELETE FROM gitscope_users WHERE github_id IN (?, ?)")) {
                delete.setLong(1, first);
                delete.setLong(2, second);
                delete.executeUpdate();
            }
        }
    }
}
