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

class GitHubRepositoryCommitServiceTests {
    private static final String SHA = "a".repeat(40);
    private static final String NODE = """
            {"oid":"%s","messageHeadline":"Ship feature","committedDate":"2026-12-31T12:00:00Z",
            "author":{"user":{"login":"octocat"}}}
            """.formatted(SHA);
    private static String response(String visibility, String nodes, boolean truncated) {
        return """
                {"data":{"repository":{"nameWithOwner":"Octocat/Example","isPrivate":%s,"visibility":"%s",
                "defaultBranchRef":{"name":"main","target":{"history":{"pageInfo":{"hasNextPage":%s},"nodes":[%s]}}}}}}
                """.formatted(!visibility.equals("PUBLIC"), visibility, truncated, nodes);
    }

    @Test
    void mapsBoundedPublicHistoryAndCachesCaseInsensitiveQueries() throws IOException {
        try (var fixture = new Fixture(response("PUBLIC", NODE, true))) {
            var service = fixture.service("token");
            var history = service.getHistory("Octocat", "Example");
            assertEquals("main", history.branch());
            assertTrue(history.truncated());
            assertEquals(1, history.commits().size());
            assertEquals(SHA, history.commits().getFirst().sha());
            assertEquals("octocat", history.commits().getFirst().authorLogin());
            assertTrue(fixture.request.get().contains("history(first: 50)"));
            assertTrue(fixture.request.get().contains("\"owner\":\"octocat\""));
            assertSame(history, service.getHistory("octocat", "example"));
            assertEquals(1, fixture.calls.get());
        }
    }

    @Test
    void excludesPrivateInternalAndMismatchedRepositoriesAndDoesNotCacheErrors() throws IOException {
        for (String payload : new String[]{response("PRIVATE", NODE, false), response("INTERNAL", NODE, false),
                response("PUBLIC", NODE, false).replace("Octocat/Example", "Other/Example")}) {
            try (var fixture = new Fixture(payload)) {
                var service = fixture.service("token");
                for (int i = 0; i < 2; i++) assertEquals(404, assertThrows(ContributionApiException.class,
                        () -> service.getHistory("octocat","example")).getStatus());
                assertEquals(2, fixture.calls.get());
            }
        }
    }

    @Test
    void rejectsBadNamesAndMissingAuthenticationWithoutNetwork() throws IOException {
        try (var fixture = new Fixture(response("PUBLIC", NODE, false))) {
            assertEquals(503, assertThrows(ContributionApiException.class,
                    () -> fixture.service("").getHistory("octocat","example")).getStatus());
            for (String name : new String[]{"..","a/b","bad%20name","a".repeat(101)}) {
                assertEquals(400, assertThrows(ContributionApiException.class,
                        () -> fixture.service("token").getHistory("octocat",name)).getStatus());
            }
            assertEquals(0, fixture.calls.get());
        }
    }

    @Test
    void distinguishesEmptyBranchFromIncompleteAndRateLimitedResponses() throws IOException {
        try (var fixture = new Fixture("""
                {"data":{"repository":{"nameWithOwner":"octocat/example","isPrivate":false,"visibility":"PUBLIC","defaultBranchRef":null}}}
                """)) {
            var history = fixture.service("token").getHistory("octocat","example");
            assertNull(history.branch());
            assertTrue(history.commits().isEmpty());
            assertFalse(history.truncated());
        }
        try (var fixture = new Fixture(response("PUBLIC", NODE + "," + NODE, false))) {
            assertEquals(502, assertThrows(ContributionApiException.class,
                    () -> fixture.service("token").getHistory("octocat","example")).getStatus());
        }
        try (var fixture = new Fixture("{\"errors\":[{\"type\":\"RATE_LIMITED\"}]}")) {
            assertEquals(429, assertThrows(ContributionApiException.class,
                    () -> fixture.service("token").getHistory("octocat","example")).getStatus());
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
        GitHubRepositoryCommitService service(String token) {
            return new GitHubRepositoryCommitService(RestClient.builder()
                    .baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build(),
                    GitHubCredentials.local(token), new GitHubRateLimitGuard());
        }
        public void close() { server.stop(0); }
    }
}
