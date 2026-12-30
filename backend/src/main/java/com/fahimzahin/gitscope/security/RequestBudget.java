package com.fahimzahin.gitscope.security;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.util.EnumMap;
import java.util.function.LongSupplier;

/** Process-local fixed windows. No user-controlled headers or secrets in keys. */
public final class RequestBudget {
    public enum Group {
        ANALYTICS(120, 600), OAUTH(20, 120), SESSION(120, 600), ACCOUNT(60, 300), OTHER(60, 300), WEBHOOK(60, 120);
        final int peerLimit;
        final int totalLimit;
        Group(int peerLimit, int totalLimit) {
            this.peerLimit = peerLimit;
            this.totalLimit = totalLimit;
        }
    }

    private static final long WINDOW = Duration.ofMinutes(1).toNanos();
    private final LongSupplier clock;
    private final EnumMap<Group, Window> totals = new EnumMap<>(Group.class);
    private final Cache<Key, Window> peers = Caffeine.newBuilder()
            .maximumSize(10_000).expireAfterAccess(Duration.ofMinutes(2)).build();

    public RequestBudget() { this(System::nanoTime); }

    RequestBudget(LongSupplier clock) {
        this.clock = clock;
        for (Group group : Group.values()) totals.put(group, new Window());
    }

    /** Return zero on admission or the minimum retry delay in whole seconds. */
    public int admit(Group group, String peer) {
        long now = clock.getAsLong();
        int retry = peers.get(new Key(group, peer), key -> new Window()).take(now, group.peerLimit);
        if (retry != 0) return retry;
        return totals.get(group).take(now, group.totalLimit);
    }

    private record Key(Group group, String peer) {}

    private static final class Window {
        private long started;
        private int count;

        synchronized int take(long now, int limit) {
            // Sampled clocks can arrive out of order on concurrent threads.
            if (count == 0 || now - started >= WINDOW) {
                started = now;
                count = 1;
                return 0;
            }
            if (count < limit) {
                count++;
                return 0;
            }
            long remaining = WINDOW - Math.max(0, now - started);
            return (int) Math.max(1, (remaining + 999_999_999L) / 1_000_000_000L);
        }
    }
}
