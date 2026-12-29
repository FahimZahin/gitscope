package com.fahimzahin.gitscope.service;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.*;

class GitHubRepositoryServiceTests {

    @Test
    void returnsMappedPublicRepositoriesAndCachesCaseInsensitiveRequests() throws IOException {
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/users/octocat/repos", exchange -> {
            calls.incrementAndGet();
            String json = """
                    [
                      {"id":1,"name":"project","language":"Java","stargazers_count":12,
                       "forks_count":2,"created_at":"2025-11-15T00:00:00Z","updated_at":"2026-01-01T00:00:00Z","fork":true,"archived":false,"private":false,
                       "pushed_at":"2025-12-25T00:00:00Z","has_issues":true,"open_issues_count":7},
                      {"id":2,"name":"hidden","private":true,"fork":false,"archived":false,"stargazers_count":0,"forks_count":0}
                    ]
                    """;
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var output = exchange.getResponseBody()) {
                output.write(bytes);
            }
        });
        server.start();
        try {
            var service = service(server);
            var result = service.getRepositories("Octocat");
            assertEquals(1, result.repositories().size());
            assertEquals("Java", result.repositories().getFirst().language());
            assertEquals(12, result.repositories().getFirst().stars());
            assertEquals("2025-11-15T00:00:00Z", result.repositories().getFirst().createdAt());
            assertEquals("2026-01-01T00:00:00Z", result.repositories().getFirst().updatedAt());
            assertTrue(result.repositories().getFirst().fork());
            assertEquals("2025-12-25T00:00:00Z", result.repositories().getFirst().pushedAt());
            assertEquals(Boolean.TRUE, result.repositories().getFirst().issuesEnabled());
            assertEquals(7, result.repositories().getFirst().openItems());
            assertFalse(result.truncated());
            assertSame(result, service.getRepositories("octocat"));
            assertEquals(1, calls.get());
            assertThrows(IllegalArgumentException.class, () -> service.getRepositories("a--b"));
            assertEquals(1, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void stopsAfterThreePagesAndReportsTruncation() throws IOException {
        AtomicInteger calls = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/users/octocat/repos", exchange -> {
            int page = calls.incrementAndGet();
            String json = "[{\"id\":" + page + ",\"name\":\"repo-" + page + "\",\"private\":false,\"fork\":false,\"archived\":false,\"stargazers_count\":0,\"forks_count\":0}]";
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.getResponseHeaders().set("Link", "<https://api.github.com/next>; rel=\"next\"");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var output = exchange.getResponseBody()) {
                output.write(bytes);
            }
        });
        server.start();
        try {
            var result = service(server).getRepositories("octocat");
            assertEquals(3, calls.get());
            assertEquals(3, result.repositories().size());
            assertTrue(result.truncated());
            assertNull(result.repositories().getFirst().pushedAt());
            assertNull(result.repositories().getFirst().issuesEnabled());
            assertNull(result.repositories().getFirst().openItems());
        } finally {
            server.stop(0);
        }
    }

    private GitHubRepositoryService service(HttpServer server) {
        return new GitHubRepositoryService(RestClient.builder()
                .baseUrl("http://127.0.0.1:" + server.getAddress().getPort())
                .build());
    }
}
