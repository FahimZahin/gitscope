package com.fahimzahin.gitscope.persistence;

import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import java.util.concurrent.ThreadLocalRandom;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

class AccountStoreTests {
    @Test
    void postgresPersistsAccountsAndBookmarksWithOwnershipAndLimit() throws Exception {
        String url = System.getenv("GITSCOPE_TEST_DATABASE_URL");
        assumeTrue(url != null && !url.isBlank(), "Set GITSCOPE_TEST_DATABASE_URL for PostgreSQL integration tests.");
        String user = System.getenv().getOrDefault("GITSCOPE_DATABASE_USER", "gitscope");
        String password = System.getenv().getOrDefault("GITSCOPE_DATABASE_PASSWORD", "");
        long first = ThreadLocalRandom.current().nextLong(1_000_000_000L, Long.MAX_VALUE - 1);
        long second = first + 1;
        var store = new AccountStore(url, user, password);
        store.initialize();
        try {
            store.recordLogin(first, ProfileSnapshot.create("developer-one", "First", null));
            store.recordLogin(second, ProfileSnapshot.create("developer-two", "Second", null));
            var original = store.save(first, ProfileSnapshot.create("Octocat", "Octocat", null)).getFirst();
            var updated = store.save(first, ProfileSnapshot.create("OCTOCAT", "Updated", null));
            assertEquals(1, updated.size());
            assertEquals(original.savedAt(), updated.getFirst().savedAt());
            assertEquals("Updated", updated.getFirst().name());
            assertTrue(store.list(second).isEmpty());
            var reopened = new AccountStore(url, user, password);
            reopened.initialize();
            reopened.recordLogin(first, ProfileSnapshot.create("renamed-developer", "First", null));
            assertEquals(1, reopened.list(first).size());
            reopened.save(second, ProfileSnapshot.create("Octocat", "Octocat", null));
            assertTrue(reopened.remove(first, "octocat").isEmpty());
            assertEquals(1, reopened.list(second).size());
            for (int i = 0; i < 100; i++) reopened.save(first, ProfileSnapshot.create("test-" + i, null, null));
            assertEquals(409, assertThrows(DatabaseException.class,
                    () -> reopened.save(first, ProfileSnapshot.create("excess", null, null))).status());
            assertEquals(100, reopened.save(first, ProfileSnapshot.create("TEST-0", "Updated", null)).size());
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
