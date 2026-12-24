package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.exception.ContributionApiException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;

class GitHubContributionServiceTests {
    private static final String CALENDAR = """
            {"data":{"user":{"contributionsCollection":{"contributionCalendar":{
              "totalContributions": 5,
              "weeks": [{"contributionDays": [
                {"date":"2026-01-02","contributionCount":5,"contributionLevel":"FOURTH_QUARTILE"},
                {"date":"2026-01-01","contributionCount":0,"contributionLevel":"NONE"}
              ]}]
            }}}}}
            """;

    @Test
    void mapsSortsAndCachesCalendarWithGraphQlVariables() throws IOException {
        AtomicInteger calls = new AtomicInteger();
        AtomicReference<String> request = new AtomicReference<>();
        HttpServer server = server(CALENDAR, calls, request);
        try {
            var service = service(server);
            var result = service.getContributions("Octocat");
            assertEquals(5, result.totalContributions());
            assertEquals("2026-01-01", result.days().getFirst().date());
            assertEquals(4, result.days().getLast().level());
            assertEquals(5, result.days().getLast().count());
            assertSame(result, service.getContributions("octocat"));
            assertEquals(1, calls.get());
            assertTrue(request.get().contains("\"login\":\"octocat\""));
            assertTrue(request.get().contains("contributionCalendar"));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void rejectsUnauthenticatedAndInvalidUsernamesWithoutHttp() {
        var service = new GitHubContributionService(RestClient.builder().baseUrl("http://127.0.0.1:1").build(), "");
        var error = assertThrows(ContributionApiException.class, () -> service.getContributions("octocat"));
        assertEquals(503, error.getStatus());
        assertThrows(IllegalArgumentException.class, () -> service.getContributions("bad--name"));
    }

    @Test
    void graphQlRateLimitIsNotCached() throws IOException {
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = server("{\"errors\":[{\"type\":\"RATE_LIMITED\",\"message\":\"limit\"}]}", calls, new AtomicReference<>());
        try {
            var service = service(server);
            for (int i = 0; i < 2; i++) {
                var error = assertThrows(ContributionApiException.class, () -> service.getContributions("octocat"));
                assertEquals(429, error.getStatus());
            }
            assertEquals(2, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void rejectsInvalidCalendarInsteadOfReturningZero() throws IOException {
        HttpServer server = server(CALENDAR.replace("\"totalContributions\": 5", "\"totalContributions\": 10"),
                new AtomicInteger(), new AtomicReference<>());
        try {
            var error = assertThrows(ContributionApiException.class, () -> service(server).getContributions("octocat"));
            assertEquals(502, error.getStatus());
        } finally {
            server.stop(0);
        }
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

    private GitHubContributionService service(HttpServer server) {
        return new GitHubContributionService(RestClient.builder()
                .baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build(), "mock-token");
    }
}
