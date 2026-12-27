package com.fahimzahin.gitscope.config;

import com.fahimzahin.gitscope.exception.GitHubRateLimitException;
import com.sun.net.httpserver.HttpServer;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.net.InetSocketAddress;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;

class GitHubUpstreamMetricsTests {
    @Test
    void countsActualUpstreamAttemptsSeparatelyFromBlockedRequests() throws Exception {
        var calls = new AtomicInteger();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            int status = calls.incrementAndGet() == 1 ? 200 : 429;
            exchange.getResponseHeaders().set("Retry-After", "60");
            exchange.sendResponseHeaders(status, -1);
            exchange.close();
        });
        server.start();
        var registry = new SimpleMeterRegistry();
        try {
            var client = RestClient.builder()
                    .baseUrl("http://127.0.0.1:" + server.getAddress().getPort())
                    .requestInterceptor(new GitHubRateLimitGuard(registry))
                    .requestInterceptor(new GitHubUpstreamMetrics(registry))
                    .build();
            client.get().uri("/users/example").retrieve().toBodilessEntity();
            assertThrows(GitHubRateLimitException.class, () -> client.get().uri("/users/example").retrieve().toBodilessEntity());
            assertThrows(GitHubRateLimitException.class, () -> client.get().uri("/users/other").retrieve().toBodilessEntity());
            assertEquals(2, calls.get());
            assertEquals(1, registry.get("gitscope.github.upstream").tags("family", "rest", "outcome", "success").timer().count());
            assertEquals(1, registry.get("gitscope.github.upstream").tags("family", "rest", "outcome", "rate_limited").timer().count());
            assertEquals(1.0, registry.get("gitscope.github.cooldown").tags("family", "rest", "event", "blocked").counter().count());
            assertEquals(1.0, registry.get("gitscope.github.cooldown").tags("family", "rest", "event", "rate_limited").counter().count());
            registry.getMeters().forEach(meter -> assertTrue(meter.getId().getTags().stream()
                    .allMatch(tag -> tag.getKey().equals("family") || tag.getKey().equals("event") || tag.getKey().equals("outcome"))));
        } finally {
            registry.close();
            server.stop(0);
        }
    }
}
