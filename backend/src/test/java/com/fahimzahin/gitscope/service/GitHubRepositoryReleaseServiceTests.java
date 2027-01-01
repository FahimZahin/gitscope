package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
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

class GitHubRepositoryReleaseServiceTests {
    private static final String NODE = """
            {"tagName":"v1.0.0","name":"First release","publishedAt":"2026-12-31T12:00:00Z",
             "isDraft":false,"isPrerelease":false,"releaseAssets":{"totalCount":3}}
            """;
    private static final String DRAFT = """
            {"tagName":"secret","name":"Secret draft","isDraft":true}
            """;
    private static String response(String visibility, String nodes, boolean truncated) {
        return """
                {"data":{"repository":{"nameWithOwner":"Octocat/Example","isPrivate":%s,"visibility":"%s",
                "releases":{"pageInfo":{"hasNextPage":%s},"nodes":[%s]}}}}
                """.formatted(!visibility.equals("PUBLIC"), visibility, truncated, nodes);
    }

    @Test
    void mapsOnlyPublishedReleasesAndCachesCaseInsensitiveQueries() throws IOException {
        try (var fixture = new Fixture(response("PUBLIC", NODE + "," + DRAFT, true))) {
            var service = fixture.service("token");
            var history = service.getReleases("Octocat", "Example");
            assertTrue(history.truncated());
            assertEquals(1, history.releases().size());
            assertEquals("v1.0.0", history.releases().getFirst().tag());
            assertEquals(3, history.releases().getFirst().assetCount());
            assertFalse(history.releases().getFirst().prerelease());
            assertTrue(fixture.request.get().contains("releases(first: 30"));
            assertTrue(fixture.request.get().contains("\"owner\":\"octocat\""));
            assertSame(history, service.getReleases("octocat", "example"));
            assertEquals(1, fixture.calls.get());
        }
    }

    @Test
    void excludesPrivateInternalAndMismatchedRepositoriesWithoutCachingErrors() throws IOException {
        for (String payload : new String[]{response("PRIVATE", NODE, false), response("INTERNAL", NODE, false),
                response("PUBLIC", NODE, false).replace("Octocat/Example", "Other/Example")}) {
            try (var fixture = new Fixture(payload)) {
                var service = fixture.service("token");
                for (int i = 0; i < 2; i++) assertEquals(404, assertThrows(ContributionApiException.class,
                        () -> service.getReleases("octocat","example")).getStatus());
                assertEquals(2, fixture.calls.get());
            }
        }
    }

    @Test
    void rejectsBadNamesAndMissingAuthenticationWithoutNetwork() throws IOException {
        try (var fixture = new Fixture(response("PUBLIC", NODE, false))) {
            assertEquals(503, assertThrows(ContributionApiException.class,
                    () -> fixture.service("").getReleases("octocat","example")).getStatus());
            for (String name : new String[]{"..","a/b","bad%20name","a".repeat(101)}) {
                assertEquals(400, assertThrows(ContributionApiException.class,
                        () -> fixture.service("token").getReleases("octocat",name)).getStatus());
            }
            assertEquals(0, fixture.calls.get());
        }
    }

    @Test
    void distinguishesEmptyAndMalformedAndRateLimitedResponses() throws IOException {
        try (var fixture = new Fixture(response("PUBLIC", DRAFT, false))) {
            var history = fixture.service("token").getReleases("octocat","example");
            assertTrue(history.releases().isEmpty());
            assertFalse(history.truncated());
        }
        for (String bad : new String[]{NODE + "," + NODE, NODE.replace("2026-12-31T12:00:00Z", "bad"), NODE.replace("\"totalCount\":3", "\"totalCount\":-1")}) {
            try (var fixture = new Fixture(response("PUBLIC", bad, false))) {
                assertEquals(502, assertThrows(ContributionApiException.class,
                        () -> fixture.service("token").getReleases("octocat","example")).getStatus());
            }
        }
        try (var fixture = new Fixture("{\"errors\":[{\"type\":\"RATE_LIMITED\"}]}")) {
            assertEquals(429, assertThrows(ContributionApiException.class,
                    () -> fixture.service("token").getReleases("octocat","example")).getStatus());
        }
    }

    private static final class Fixture implements AutoCloseable {
        final HttpServer server;
        final AtomicInteger calls = new AtomicInteger();
        final AtomicReference<String> request = new AtomicReference<>();
        Fixture(String payload) throws IOException {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/graphql", exchange -> {
                calls.incrementAndGet();
                request.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, bytes.length);
                try (var output = exchange.getResponseBody()) { output.write(bytes); }
            });
            server.start();
        }
        GitHubRepositoryReleaseService service(String token) {
            return new GitHubRepositoryReleaseService(RestClient.builder()
                    .baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build(),
                    GitHubCredentials.local(token), new GitHubRateLimitGuard());
        }
        public void close() { server.stop(0); }
    }
}
