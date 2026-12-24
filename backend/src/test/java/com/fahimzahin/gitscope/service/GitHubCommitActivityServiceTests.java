package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.exception.ContributionApiException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;

class GitHubCommitActivityServiceTests {
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-25T12:30:00Z"), ZoneOffset.UTC);

    @Test
    void mapsTwelveMonthsAndUsesInclusiveNonOverlappingUtcRanges() throws IOException {
        AtomicInteger calls = new AtomicInteger();
        AtomicReference<String> request = new AtomicReference<>();
        HttpServer server = server(response(12), calls, request);
        try {
            var service = service(server, "mock-token", CLOCK);
            var activity = service.getActivity("Octocat");
            assertEquals("2026-12-25T12:30:00Z", activity.asOf());
            assertEquals(12, activity.months().size());
            assertEquals("2026-01", activity.months().getFirst().month());
            assertEquals(0, activity.months().getFirst().commits());
            assertFalse(activity.months().getFirst().partial());
            assertEquals("2026-12", activity.months().getLast().month());
            assertEquals(11, activity.months().getLast().commits());
            assertEquals(1, activity.months().getLast().repositories());
            assertEquals(3, activity.months().getLast().restrictedContributions());
            assertTrue(activity.months().getLast().partial());
            assertTrue(request.get().contains("\"login\":\"octocat\""));
            assertTrue(request.get().contains("\"from0\":\"2026-01-01T00:00:00Z\""));
            assertTrue(request.get().contains("\"to0\":\"2026-01-31T23:59:59Z\""));
            assertTrue(request.get().contains("\"from1\":\"2026-02-01T00:00:00Z\""));
            assertTrue(request.get().contains("\"to1\":\"2026-02-28T23:59:59Z\""));
            assertTrue(request.get().contains("\"to11\":\"2026-12-25T12:30:00Z\""));
            assertTrue(request.get().contains("totalCommitContributions"));
            assertSame(activity, service.getActivity("octocat"));
            assertEquals(1, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void handlesLeapYearsAndRollingYearBoundaries() throws IOException {
        AtomicReference<String> request = new AtomicReference<>();
        HttpServer server = server(response(12), new AtomicInteger(), request);
        try {
            Clock leap = Clock.fixed(Instant.parse("2024-03-01T00:00:00Z"), ZoneOffset.UTC);
            var activity = service(server, "mock-token", leap).getActivity("octocat");
            assertEquals("2023-04", activity.months().getFirst().month());
            assertEquals("2024-03", activity.months().getLast().month());
            assertTrue(request.get().contains("\"to10\":\"2024-02-29T23:59:59Z\""));
            assertTrue(request.get().contains("\"from11\":\"2024-03-01T00:00:00Z\""));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void rejectsMissingMonthsWithoutFillingFakeZerosAndDoesNotCacheFailure() throws IOException {
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = server(response(11), calls, new AtomicReference<>());
        try {
            var service = service(server, "mock-token", CLOCK);
            for (int i = 0; i < 2; i++) {
                var error = assertThrows(ContributionApiException.class, () -> service.getActivity("octocat"));
                assertEquals(502, error.getStatus());
            }
            assertEquals(2, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void handlesGraphQlRateLimitsAndMissingAuthentication() throws IOException {
        HttpServer server = server("{\"errors\":[{\"type\":\"RATE_LIMITED\"}]}", new AtomicInteger(), new AtomicReference<>());
        try {
            var rateLimit = assertThrows(ContributionApiException.class, () -> service(server, "mock-token", CLOCK).getActivity("octocat"));
            assertEquals(429, rateLimit.getStatus());
            var unauthenticated = service(server, "", CLOCK);
            assertEquals(503, assertThrows(ContributionApiException.class,
                    () -> unauthenticated.getActivity("octocat")).getStatus());
            assertThrows(IllegalArgumentException.class, () -> unauthenticated.getActivity("bad--name"));
        } finally {
            server.stop(0);
        }
    }

    private String response(int count) {
        List<String> months = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            months.add("""
                    "m%d":{"totalCommitContributions":%d,"totalRepositoriesWithContributedCommits":%d,"restrictedContributionsCount":3}
                    """.formatted(i, i, i == 0 ? 0 : 1));
        }
        return "{\"data\":{\"user\":{" + String.join(",", months) + "}}}";
    }

    private HttpServer server(String json, AtomicInteger calls, AtomicReference<String> request) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/graphql", exchange -> {
            calls.incrementAndGet();
            request.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var output = exchange.getResponseBody()) {
                output.write(bytes);
            }
        });
        server.start();
        return server;
    }

    private GitHubCommitActivityService service(HttpServer server, String token, Clock clock) {
        return new GitHubCommitActivityService(RestClient.builder()
                .baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build(), token, clock);
    }
}
