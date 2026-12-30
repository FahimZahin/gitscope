package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.dto.DeveloperRepository;
import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import java.time.Instant;
import java.util.concurrent.ThreadLocalRandom;
import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

class RepositoryMonitorStoreTests {
    private static final Instant NOW = Instant.parse("2026-12-29T00:00:00Z");
    private RepositoryWatchObservation observation(int stars, Integer open, int seconds) {
        return new RepositoryWatchObservation("sample", stars, 2, open, NOW.minusSeconds(86400), false, NOW.plusSeconds(seconds));
    }

    @Test
    void reportsChangesWithoutInventingUnknownValuesAndDetectsInactivityTransition() {
        var base = observation(10, null, 0);
        var changed = observation(12, 4, 61);
        assertEquals(java.util.List.of("Stars 10 → 12 (+2)"), changed.changesFrom(base));
        assertTrue(base.changesFrom(changed).isEmpty());
        assertTrue(observation(10, null, 61).changesFrom(base).isEmpty());
        var oldPush = NOW.minusSeconds(89L*86400);
        var before = new RepositoryWatchObservation("old", 3, 1, 0, oldPush, false, NOW);
        var after = new RepositoryWatchObservation("renamed", 2, 2, 1, oldPush, false, NOW.plusSeconds(86400));
        assertEquals(5, after.changesFrom(before).size());
        assertTrue(after.changesFrom(before).stream().anyMatch(value -> value.contains("90 days")));
        var repo = new DeveloperRepository(1, "sample", null, null, 0,0,null,null,false,false,"future",null,-1);
        var captured = RepositoryWatchObservation.capture(repo, NOW);
        assertNull(captured.pushedAt());
        assertNull(captured.openItems());
    }

    @Test
    void persistsBaselinesAndAlertsWithoutCrossAccountAccess() throws Exception {
        String url = System.getenv("GITSCOPE_TEST_DATABASE_URL");
        assumeTrue(url != null && !url.isBlank(), "Set separate PostgreSQL test URL.");
        String user = System.getenv().getOrDefault("GITSCOPE_DATABASE_USER","gitscope");
        String password = System.getenv().getOrDefault("GITSCOPE_DATABASE_PASSWORD","");
        long first = ThreadLocalRandom.current().nextLong(1_000_000_000L, Long.MAX_VALUE-1), second = first+1;
        var accounts = new AccountStore(url,user,password);
        accounts.initialize();
        var store = new RepositoryMonitorStore(accounts);
        try {
            accounts.recordLogin(first, ProfileSnapshot.create("first","First",null));
            accounts.recordLogin(second, ProfileSnapshot.create("second","Second",null));
            var initial = store.add(first,"Example",42,observation(5,null,0));
            long id = initial.watches().getFirst().id();
            assertTrue(initial.alerts().isEmpty());
            assertEquals(5, store.add(first,"example",42,observation(99,3,10)).watches().getFirst().stars());
            assertTrue(store.get(second).watches().isEmpty());
            assertEquals(404, assertThrows(DatabaseException.class, () -> store.getWatch(second,id)).status());
            assertEquals(409, assertThrows(DatabaseException.class, () -> store.check(first,id,observation(6,1,59))).status());
            var changed = store.check(first,id,observation(6,1,60));
            assertEquals(1, changed.alerts().size());
            assertFalse(changed.alerts().getFirst().read());
            assertFalse(changed.alerts().getFirst().message().contains("Open issues"));
            long alertId = changed.alerts().getFirst().id();
            store.markRead(second,alertId);
            assertFalse(store.get(first).alerts().getFirst().read());
            assertTrue(store.markRead(first,alertId).alerts().getFirst().read());
            assertEquals(1,store.check(first,id,observation(6,1,120)).alerts().size());
            assertEquals(409,assertThrows(DatabaseException.class, () -> store.check(first,id,observation(3,1,61))).status());
            // Exceed the retention limit with distinct observations spaced by a minute.
            for (int i=3;i<=202;i++) store.check(first,id,observation(6+i,1,i*60));
            var restored = new RepositoryMonitorStore(new AccountStore(url,user,password)).get(first);
            assertEquals(200, restored.alerts().size());
            assertTrue(store.markRead(first,null).alerts().stream().allMatch(RepositoryMonitorStore.Alert::read));
            for(int i=1;i<20;i++) store.add(first,"example",42+i,observation(1,0,0));
            assertEquals(409,assertThrows(DatabaseException.class, () -> store.add(first,"example",999,observation(0,0,0))).status());
            assertEquals(20, store.remove(second,id).watches().size()+store.get(first).watches().size());
            var removed = store.remove(first,id);
            assertEquals(19,removed.watches().size()); assertTrue(removed.alerts().isEmpty());
        } finally {
            try(var connection=DriverManager.getConnection(url,user,password); var delete=connection.prepareStatement("DELETE FROM gitscope_users WHERE github_id IN (?,?)")){
                delete.setLong(1,first); delete.setLong(2,second); delete.executeUpdate();
            }
        }
    }
    @Test
    void automaticWatchesRequireConsentAndPersistClaimsAcrossWorkers() throws Exception {
        String url = System.getenv("GITSCOPE_TEST_DATABASE_URL");
        assumeTrue(url != null && !url.isBlank(), "Set separate PostgreSQL test URL.");
        String user = System.getenv().getOrDefault("GITSCOPE_DATABASE_USER","gitscope");
        String password = System.getenv().getOrDefault("GITSCOPE_DATABASE_PASSWORD","");
        long owner = ThreadLocalRandom.current().nextLong(1_000_000_000L, Long.MAX_VALUE-1);
        var accounts = new AccountStore(url,user,password);
        accounts.initialize();
        var store = new RepositoryMonitorStore(accounts);
        try {
            accounts.recordLogin(owner, ProfileSnapshot.create("automatic","Automatic",null));
            long id = store.add(owner,"example",42,observation(1,0,0)).watches().getFirst().id();
            long second = store.add(owner,"example",43,observation(1,0,0)).watches().stream().filter(w -> w.repositoryId()==43).findFirst().orElseThrow().id();
            var due = NOW.plusSeconds(21600);
            assertTrue(store.claimDue(owner,due).isEmpty());
            store.setAutomatic(owner,id,true); store.setAutomatic(owner,second,true);
            assertTrue(store.claimDue(owner,due.minusSeconds(1)).isEmpty());
            var claim = store.claimDue(owner,due).orElseThrow();
            assertEquals(id,claim.id());
            assertEquals(due.toString(),claim.lastAutomaticAttemptAt());
            var restarted = new RepositoryMonitorStore(accounts);
            assertTrue(restarted.claimDue(owner,due.plusSeconds(899)).isEmpty());
            var change = restarted.finishScheduled(owner,id,due,observation(2,0,21600)).orElseThrow();
            assertTrue(change.message().contains("Stars"));
            assertTrue(restarted.finishScheduled(owner,id,due,observation(2,0,21600)).isEmpty());
            assertEquals(1,store.get(owner).alerts().size());
            var secondClaim = restarted.claimDue(owner,due.plusSeconds(900)).orElseThrow();
            assertEquals(second,secondClaim.id());
            store.setAutomatic(owner,second,false);
            assertTrue(restarted.finishScheduled(owner,second,due.plusSeconds(900),observation(4,0,22500)).isEmpty());
            assertEquals(1,store.getWatch(owner,second).stars());
        } finally {
            try(var connection=DriverManager.getConnection(url,user,password); var delete=connection.prepareStatement("DELETE FROM gitscope_users WHERE github_id=?")){
                delete.setLong(1,owner); delete.executeUpdate();
            }
        }
    }

}
