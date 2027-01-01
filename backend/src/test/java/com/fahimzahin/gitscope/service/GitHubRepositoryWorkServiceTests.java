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

class GitHubRepositoryWorkServiceTests {
    private static final String ISSUE = """
            {"number":1,"title":"Issue","state":"CLOSED","createdAt":"2026-12-30T12:00:00Z","closedAt":"2026-12-31T12:00:00Z"}
            """;
    private static final String PULL = """
            {"number":2,"title":"Pull","state":"MERGED","isDraft":false,"createdAt":"2026-12-29T12:00:00Z",
            "closedAt":"2026-12-31T12:00:00Z","mergedAt":"2026-12-31T12:00:00Z"}
            """;
    private static String response(String visibility, String issues, String pulls) {
        return """
                {"data":{"repository":{"nameWithOwner":"Octocat/Example","isPrivate":%s,"visibility":"%s",
                "openIssues":{"totalCount":5},"closedIssues":{"totalCount":9},"openPulls":{"totalCount":2},
                "closedPulls":{"totalCount":1},"mergedPulls":{"totalCount":3},
                "issues":{"pageInfo":{"hasNextPage":true},"nodes":[%s]},
                "pulls":{"pageInfo":{"hasNextPage":false},"nodes":[%s]}}}}
                """.formatted(!visibility.equals("PUBLIC"),visibility,issues,pulls);
    }

    @Test
    void mapsCountsAndSampleSeparatelyAndCachesCaseInsensitiveQueries() throws IOException {
        try (var fixture = new Fixture(response("PUBLIC",ISSUE,PULL))) {
            var service = fixture.service("token");
            var history = service.getWork("Octocat","Example");
            assertEquals(5,history.counts().openIssues());
            assertEquals(3,history.counts().mergedPulls());
            assertTrue(history.issuesTruncated());
            assertFalse(history.pullsTruncated());
            assertEquals(2,history.items().size());
            assertEquals("ISSUE",history.items().getFirst().kind());
            assertEquals("MERGED",history.items().getLast().state());
            assertEquals("2026-12-31T12:00:00Z",history.items().getLast().finishedAt());
            assertTrue(fixture.request.get().contains("pullRequests(first: 20"));
            assertTrue(fixture.request.get().contains("\"owner\":\"octocat\""));
            assertSame(history,service.getWork("octocat","example"));
            assertEquals(1,fixture.calls.get());
        }
    }

    @Test
    void excludesPrivateInternalAndMismatchedRepositoriesWithoutCachingErrors() throws IOException {
        for (String payload : new String[]{response("PRIVATE",ISSUE,PULL),response("INTERNAL",ISSUE,PULL),
                response("PUBLIC",ISSUE,PULL).replace("Octocat/Example","Other/Example")}) {
            try (var fixture = new Fixture(payload)) {
                var service=fixture.service("token");
                for(int i=0;i<2;i++) assertEquals(404,assertThrows(ContributionApiException.class,
                        ()->service.getWork("octocat","example")).getStatus());
                assertEquals(2,fixture.calls.get());
            }
        }
    }

    @Test
    void rejectsBadNamesAndMissingAuthenticationWithoutNetwork() throws IOException {
        try(var fixture=new Fixture(response("PUBLIC",ISSUE,PULL))) {
            assertEquals(503,assertThrows(ContributionApiException.class,
                    ()->fixture.service("").getWork("octocat","example")).getStatus());
            for(String name:new String[]{"..","a/b","bad%20name","a".repeat(101)}) {
                assertEquals(400,assertThrows(ContributionApiException.class,
                        ()->fixture.service("token").getWork("octocat",name)).getStatus());
            }
            assertEquals(0,fixture.calls.get());
        }
    }

    @Test
    void handlesMissingDatesAndRejectsMalformedAndRateLimitedResponses() throws IOException {
        try(var fixture=new Fixture(response("PUBLIC",ISSUE.replace("\"state\":\"CLOSED\"","\"state\":\"OPEN\""),""))) {
            var history=fixture.service("token").getWork("octocat","example");
            assertEquals(1,history.items().size());
            assertNull(history.items().getFirst().finishedAt());
        }
        for(String bad:new String[]{response("PUBLIC",ISSUE, PULL.replace("\"number\":2","\"number\":1")),
                response("PUBLIC",ISSUE.replace("2026-12-31T12:00:00Z","2026-12-01T12:00:00Z"),PULL),
                response("PUBLIC",ISSUE,PULL).replace("\"totalCount\":5","\"totalCount\":-1")}) {
            try(var fixture=new Fixture(bad)) {
                assertEquals(502,assertThrows(ContributionApiException.class,
                        ()->fixture.service("token").getWork("octocat","example")).getStatus());
            }
        }
        try(var fixture=new Fixture("{\"errors\":[{\"type\":\"RATE_LIMITED\"}]}")) {
            assertEquals(429,assertThrows(ContributionApiException.class,
                    ()->fixture.service("token").getWork("octocat","example")).getStatus());
        }
    }

    private static final class Fixture implements AutoCloseable {
        final HttpServer server;
        final AtomicInteger calls=new AtomicInteger();
        final AtomicReference<String> request=new AtomicReference<>();
        Fixture(String payload) throws IOException {
            server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
            server.createContext("/graphql",exchange->{
                calls.incrementAndGet();
                request.set(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
                byte[] bytes=payload.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type","application/json");
                exchange.sendResponseHeaders(200,bytes.length);
                try(var output=exchange.getResponseBody()){output.write(bytes);}
            });
            server.start();
        }
        GitHubRepositoryWorkService service(String token) {
            return new GitHubRepositoryWorkService(RestClient.builder()
                    .baseUrl("http://127.0.0.1:"+server.getAddress().getPort()).build(),
                    GitHubCredentials.local(token),new GitHubRateLimitGuard());
        }
        public void close(){server.stop(0);}
    }
}
