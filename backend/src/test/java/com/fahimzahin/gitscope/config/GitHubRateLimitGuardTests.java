package com.fahimzahin.gitscope.config;

import com.fahimzahin.gitscope.exception.GitHubRateLimitException;
import com.fahimzahin.gitscope.exception.GlobalExceptionHandler;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZoneId;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;

class GitHubRateLimitGuardTests {
    private static final Instant NOW = Instant.parse("2026-12-27T10:00:00Z");

    @Test
    void recognizesOnlyRateLimitStatusesAndHonorsBothHeaders() {
        HttpHeaders headers = new HttpHeaders();
        assertFalse(GitHubRateLimitGuard.isRateLimited(403, headers));
        assertTrue(GitHubRateLimitGuard.isRateLimited(429, headers));
        assertEquals(NOW.plusSeconds(60), GitHubRateLimitGuard.retryAt(headers, NOW));
        headers.set(HttpHeaders.RETRY_AFTER, "120");
        headers.set("X-RateLimit-Remaining", "0");
        headers.set("X-RateLimit-Reset", Long.toString(NOW.plusSeconds(240).getEpochSecond()));
        assertTrue(GitHubRateLimitGuard.isRateLimited(403, headers));
        assertEquals(NOW.plusSeconds(240), GitHubRateLimitGuard.retryAt(headers, NOW));
        headers.set("X-RateLimit-Reset", "invalid");
        assertEquals(NOW.plusSeconds(120), GitHubRateLimitGuard.retryAt(headers, NOW));
    }

    @Test
    void acceptsHttpDateAndBoundsAbnormalHints() {
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.RETRY_AFTER, "Sun, 27 Dec 2026 10:03:00 GMT");
        assertEquals(NOW.plusSeconds(180), GitHubRateLimitGuard.retryAt(headers, NOW));
        headers.set(HttpHeaders.RETRY_AFTER, "99999999999");
        assertEquals(NOW.plusSeconds(86400), GitHubRateLimitGuard.retryAt(headers, NOW));
        headers.set(HttpHeaders.RETRY_AFTER, "-10");
        assertEquals(NOW.plusSeconds(60), GitHubRateLimitGuard.retryAt(headers, NOW));
    }

    @Test
    void successfulLastRequestStillReturnsThenBlocksFurtherRestCallsButNotGraphQl() throws Exception {
        var guard = new GitHubRateLimitGuard(Clock.fixed(NOW, ZoneOffset.UTC));
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            calls.incrementAndGet();
            if (!exchange.getRequestURI().getPath().equals("/graphql")) {
                exchange.getResponseHeaders().set("X-RateLimit-Remaining", "0");
                exchange.getResponseHeaders().set("X-RateLimit-Reset", Long.toString(NOW.plusSeconds(180).getEpochSecond()));
            }
            exchange.sendResponseHeaders(200, -1);
            exchange.close();
        });
        server.start();
        try {
            RestClient client = RestClient.builder().baseUrl("http://127.0.0.1:" + server.getAddress().getPort())
                    .requestInterceptor(guard).build();
            assertEquals(200, client.get().uri("/users/first").retrieve().toBodilessEntity().getStatusCode().value());
            var blocked = assertThrows(GitHubRateLimitException.class,
                    () -> client.get().uri("/users/second").retrieve().toBodilessEntity());
            assertEquals(NOW.plusSeconds(180), blocked.retryAt());
            assertEquals(1, calls.get());
            assertDoesNotThrow(() -> guard.check("another-login:rest"));
            assertEquals(200, client.post().uri("/graphql").retrieve().toBodilessEntity().getStatusCode().value());
            assertEquals(2, calls.get());
            assertEquals(NOW.plusSeconds(60), guard.graphQlLimited(new HttpHeaders()).retryAt());
            assertThrows(GitHubRateLimitException.class, () -> client.post().uri("/graphql").retrieve().toBodilessEntity());
            assertEquals(2, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void rejectionPreventsMoreUpstreamCallsUntilDeadlineThenAllowsRequest() throws Exception {
        AtomicReference<Instant> current = new AtomicReference<>(NOW);
        Clock clock = new Clock() {
            @Override public ZoneId getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(ZoneId zone) { return this; }
            @Override public Instant instant() { return current.get(); }
        };
        var guard = new GitHubRateLimitGuard(clock);
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            int count = calls.incrementAndGet();
            if (count == 1) exchange.getResponseHeaders().set("Retry-After", "10");
            exchange.sendResponseHeaders(count == 1 ? 429 : 200, -1);
            exchange.close();
        });
        server.start();
        try {
            RestClient client = RestClient.builder().baseUrl("http://127.0.0.1:" + server.getAddress().getPort())
                    .requestInterceptor(guard).build();
            var first = assertThrows(GitHubRateLimitException.class,
                    () -> client.get().uri("/users/first").retrieve().toBodilessEntity());
            assertEquals(NOW.plusSeconds(10), first.retryAt());
            assertThrows(GitHubRateLimitException.class,
                    () -> client.get().uri("/users/second").retrieve().toBodilessEntity());
            assertEquals(1, calls.get());
            current.set(NOW.plusSeconds(10));
            assertEquals(200, client.get().uri("/users/second").retrieve().toBodilessEntity().getStatusCode().value());
            assertEquals(2, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void mapsCooldownToRetryAfterHeaderWithoutExposingUpstreamBody() {
        var result = new GlobalExceptionHandler().githubRateLimit(new GitHubRateLimitException(Instant.now().plusSeconds(120)));
        assertEquals(429, result.getStatusCode().value());
        assertTrue(Long.parseLong(result.getHeaders().getFirst(HttpHeaders.RETRY_AFTER)) > 0);
        assertEquals(429, result.getBody().status());
    }
}
