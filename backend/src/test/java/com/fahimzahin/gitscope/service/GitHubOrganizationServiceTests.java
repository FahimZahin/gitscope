package com.fahimzahin.gitscope.service;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;

class GitHubOrganizationServiceTests {
    @Test
    void publicPortfolioAndMembersAreIndependentlyBoundedAndCached() throws IOException {
        AtomicInteger profiles = new AtomicInteger(), repos = new AtomicInteger(), members = new AtomicInteger();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/orgs/example", exchange -> {
            profiles.incrementAndGet();
            respond(exchange, """
                    {"login":"Example","name":"Example org","description":"Public portfolio","public_repos":999,"total_private_repos":100}
                    """, false);
        });
        server.createContext("/orgs/example/repos", exchange -> {
            int page = repos.incrementAndGet();
            assertTrue(exchange.getRequestURI().getQuery().contains("type=public"));
            assertTrue(exchange.getRequestURI().getQuery().contains("page=" + page));
            respond(exchange, """
                    [{"id":1,"name":"public","private":false,"visibility":"public","fork":false,"archived":false,"stargazers_count":3,"forks_count":1,"open_issues_count":2},
                     {"id":2,"name":"private","private":true,"visibility":"private","fork":false,"archived":false,"stargazers_count":0,"forks_count":0},
                     {"id":3,"name":"internal","private":false,"visibility":"internal","fork":false,"archived":false,"stargazers_count":0,"forks_count":0}]
                    """, true);
        });
        server.createContext("/orgs/example/public_members", exchange -> {
            members.incrementAndGet();
            respond(exchange, "[{\"login\":\"Alice\"},{\"login\":\"alice\"},{\"login\":\"Bob\"}]", true);
        });
        server.start();
        try {
            var service = new GitHubOrganizationService(RestClient.builder().baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build());
            assertThrows(IllegalArgumentException.class, () -> service.getOrganization("bad/name"));
            var portfolio = service.getOrganization("Example");
            assertEquals(999, portfolio.publicRepos());
            assertEquals(1, portfolio.repositoryOverview().repositories().size());
            assertEquals("public", portfolio.repositoryOverview().repositories().getFirst().name());
            assertEquals(2, portfolio.repositoryOverview().repositories().getFirst().openItems());
            assertTrue(portfolio.repositoryOverview().truncated());
            assertEquals(0, members.get());
            assertSame(portfolio, service.getOrganization("example"));
            assertEquals(1, profiles.get());
            assertEquals(3, repos.get());
            var roster = service.getPublicMembers("Example");
            assertEquals(java.util.List.of("Alice", "Bob"), roster.members());
            assertTrue(roster.truncated());
            assertSame(roster, service.getPublicMembers("example"));
            assertEquals(2, members.get());
        } finally { server.stop(0); }
    }

    private static void respond(HttpExchange exchange, String json, boolean next) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        if (next) exchange.getResponseHeaders().set("Link", "<https://untrusted.invalid/next>; rel=\"next\"");
        exchange.sendResponseHeaders(200, bytes.length);
        try (var output = exchange.getResponseBody()) { output.write(bytes); }
    }
}
