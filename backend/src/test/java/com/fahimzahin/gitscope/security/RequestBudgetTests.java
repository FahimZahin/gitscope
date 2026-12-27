package com.fahimzahin.gitscope.security;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RequestBudgetTests {
    @Test
    void separatesPeersAndGroupsAndResetsAtWindowBoundary() {
        var clock = new AtomicLong();
        var budget = new RequestBudget(clock::get);
        for (int i = 0; i < 20; i++) assertEquals(0, budget.admit(RequestBudget.Group.OAUTH, "peer-a"));
        assertEquals(60, budget.admit(RequestBudget.Group.OAUTH, "peer-a"));
        assertEquals(0, budget.admit(RequestBudget.Group.OAUTH, "peer-b"));
        assertEquals(0, budget.admit(RequestBudget.Group.SESSION, "peer-a"));
        clock.set(Duration.ofSeconds(59).toNanos());
        assertEquals(1, budget.admit(RequestBudget.Group.OAUTH, "peer-a"));
        clock.set(Duration.ofSeconds(60).toNanos());
        assertEquals(0, budget.admit(RequestBudget.Group.OAUTH, "peer-a"));
    }

    @Test
    void capsAggregateAdmissionEvenWhenPeerChanges() {
        var budget = new RequestBudget(() -> 0L);
        for (int i = 0; i < 120; i++) assertEquals(0, budget.admit(RequestBudget.Group.OAUTH, "peer-" + i));
        assertEquals(60, budget.admit(RequestBudget.Group.OAUTH, "another-peer"));
    }

    @Test
    void concurrentRequestsCannotExceedPeerBudget() {
        var budget = new RequestBudget(() -> 0L);
        long admitted = IntStream.range(0, 250).parallel()
                .filter(i -> budget.admit(RequestBudget.Group.OAUTH, "same-peer") == 0).count();
        assertEquals(20, admitted);
    }
}
