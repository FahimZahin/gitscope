package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.dto.*;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class AnalyticsSnapshotTests {
    private DeveloperProfile profile(int repos) {
        return new DeveloperProfile("Octocat", "Octocat", null, null, null, null, null, null,
                repos, 2, 3, 4, null, null);
    }

    private DeveloperRepository repo(long id, int stars, int forks) {
        return new DeveloperRepository(id, "repo", null, null, stars, forks, null, null, false, false, null, null, null);
    }

    @Test
    void computesCompleteTotalsWithUtcDayAndLongSums() {
        Instant instant = Instant.parse("2026-12-26T23:59:59Z");
        var snapshot = AnalyticsSnapshot.capture(profile(2), new RepositoryOverview(
                List.of(repo(1, Integer.MAX_VALUE, 2), repo(2, Integer.MAX_VALUE, 3)), false), instant);
        assertEquals("2026-12-26", snapshot.day());
        assertEquals(4294967294L, snapshot.totalStars().longValue());
        assertEquals(5L, snapshot.totalForks().longValue());
        assertEquals(3, snapshot.followers());
        assertEquals(4, snapshot.following());
        var empty = AnalyticsSnapshot.capture(profile(0), new RepositoryOverview(List.of(), false), instant);
        assertEquals(0L, empty.totalStars().longValue());
    }

    @Test
    void withholdsTruncatedInconsistentOrDuplicateRepositoryTotals() {
        Instant now = Instant.now();
        assertNull(AnalyticsSnapshot.capture(profile(1), new RepositoryOverview(List.of(repo(1, 9, 1)), true), now).totalStars());
        assertNull(AnalyticsSnapshot.capture(profile(2), new RepositoryOverview(List.of(repo(1, 9, 1)), false), now).totalForks());
        assertNull(AnalyticsSnapshot.capture(profile(2), new RepositoryOverview(List.of(repo(1, 9, 1), repo(1, 9, 1)), false), now).totalStars());
    }
}
