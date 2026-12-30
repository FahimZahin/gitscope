package com.fahimzahin.gitscope.persistence;

import java.sql.DriverManager;
import java.time.Instant;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static com.fahimzahin.gitscope.persistence.RepositoryMonitorStore.WebhookOutcome.*;

class WebhookStoreTests {
    @Test void persistsOneAlertAcrossRedeliveryAndRestartWithoutChangingBaselineOrOtherAccount() throws Exception {
        String url = System.getenv("GITSCOPE_TEST_DATABASE_URL");
        assumeTrue(url != null && !url.isBlank(), "Set separate PostgreSQL test URL.");
        String user = System.getenv().getOrDefault("GITSCOPE_DATABASE_USER", "gitscope");
        String password = System.getenv().getOrDefault("GITSCOPE_DATABASE_PASSWORD", "");
        long owner = ThreadLocalRandom.current().nextLong(1_000_000_000L, Long.MAX_VALUE - 1), other = owner + 1;
        var accounts = new AccountStore(url, user, password);
        accounts.initialize();
        var store = new RepositoryMonitorStore(accounts);
        Instant now = Instant.parse("2026-12-30T00:00:00Z");
        var baseline = new RepositoryWatchObservation("sample", 10, 0, 0, now, false, now);
        try {
            accounts.recordLogin(owner, ProfileSnapshot.create("owner", "Owner", null));
            accounts.recordLogin(other, ProfileSnapshot.create("other", "Other", null));
            var original = store.add(owner, "owner", 42, baseline).watches().getFirst();
            store.add(other, "owner", 42, baseline);
            String receipt = "a12b3456-c789-4def-8123-456789abcdef", digest = "a".repeat(64);
            assertEquals(UNWATCHED, store.recordWebhook(owner, 43, receipt, digest, "GitHub event: Push received.", now));
            assertEquals(ACCEPTED, store.recordWebhook(owner, 42, receipt, digest, "GitHub event: Push received.", now));
            var restarted = new RepositoryMonitorStore(accounts);
            assertEquals(DUPLICATE, restarted.recordWebhook(owner, 42, receipt, "b".repeat(64), "GitHub event: Push received.", now));
            assertEquals(DUPLICATE, restarted.recordWebhook(owner, 42, "b12b3456-c789-4def-8123-456789abcdef", digest, "GitHub event: Push received.", now));
            var view = restarted.get(owner);
            assertEquals(1, view.alerts().size());
            assertFalse(view.alerts().getFirst().read());
            assertEquals(original, view.watches().getFirst());
            assertTrue(restarted.get(other).alerts().isEmpty());
            assertTrue(restarted.remove(owner, original.id()).alerts().isEmpty());
        } finally {
            try (var connection = DriverManager.getConnection(url, user, password);
                 var delete = connection.prepareStatement("DELETE FROM gitscope_users WHERE github_id IN (?,?)")) {
                delete.setLong(1, owner); delete.setLong(2, other); delete.executeUpdate();
            }
        }
    }
}
