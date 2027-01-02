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

class GitHubRepositoryLanguageServiceTests {
    private static String response(String visibility, int count, int bytes, boolean truncated, String edges) {
        return """
                {"data":{"repository":{"nameWithOwner":"Octocat/Example","isPrivate":%s,"visibility":"%s",
                "languages":{"totalCount":%d,"totalSize":%d,"pageInfo":{"hasNextPage":%s},"edges":[%s]}}}}
                """.formatted(!visibility.equals("PUBLIC"),visibility,count,bytes,truncated,edges);
    }

    private static String edge(String language, int bytes) {
        return """
                {"size":%d,"node":{"name":"%s"}}
                """.formatted(bytes,language);
    }
    private static String complete() {
        return response("PUBLIC",2,300,false,edge("CSS",100)+","+edge("Java",200));
    }

    @Test
    void mapsAndCachesReportedBytes() throws IOException {
        try(var fixture=new Fixture(complete())) {
            var service=fixture.service("token");
            var result=service.getLanguages("Octocat","Example");
            assertEquals(300,result.totalBytes());
            assertEquals(2,result.totalCount());
            assertEquals("Java",result.languages().getFirst().name());
            assertEquals(200,result.languages().getFirst().bytes());
            assertFalse(result.truncated());
            assertSame(result,service.getLanguages("octocat","example"));
            assertEquals(1,fixture.calls.get());
            assertTrue(fixture.request.get().contains("languages(first: 100"));
        }
    }

    @Test
    void supportsEmptyAndBoundedResults() throws IOException {
        try(var fixture=new Fixture(response("PUBLIC",0,0,false,""))) {
            assertTrue(fixture.service("token").getLanguages("octocat","example").languages().isEmpty());
        }
        String edges=java.util.stream.IntStream.range(0,100)
                .mapToObj(i->edge("Language"+i,10)).collect(java.util.stream.Collectors.joining(","));
        try(var fixture=new Fixture(response("PUBLIC",101,1005,true,edges))) {
            var data=fixture.service("token").getLanguages("octocat","example");
            assertEquals(100,data.languages().size());
            assertEquals(1005,data.totalBytes());
            assertTrue(data.truncated());
        }
    }

    @Test
    void rejectsPrivateMismatchedAndUnauthenticatedRequests() throws IOException {
        for(String payload:new String[]{response("PRIVATE",0,0,false,""),response("INTERNAL",0,0,false,""),
                complete().replace("Octocat/Example","Other/Example")}) {
            try(var fixture=new Fixture(payload)) {
                var service=fixture.service("token");
                for(int i=0;i<2;i++) assertEquals(404,assertThrows(ContributionApiException.class,
                        ()->service.getLanguages("octocat","example")).getStatus());
                assertEquals(2,fixture.calls.get());
            }
        }
        try(var fixture=new Fixture(complete())) {
            assertEquals(503,assertThrows(ContributionApiException.class,
                    ()->fixture.service("").getLanguages("octocat","example")).getStatus());
            assertEquals(400,assertThrows(ContributionApiException.class,
                    ()->fixture.service("token").getLanguages("octocat","../unsafe")).getStatus());
            assertEquals(0,fixture.calls.get());
        }
    }

    @Test
    void rejectsInvalidTotalsDuplicateNamesAndPartialErrors() throws IOException {
        for(String payload:new String[]{response("PUBLIC",2,300,false,edge("Java",200)+","+edge("java",100)),
                response("PUBLIC",1,10,false,edge("Java",20)),response("PUBLIC",2,1,true,edge("Java",1)),
                response("PUBLIC",1,0,false,edge("Java",0)),response("PUBLIC",2,300,false,edge("Java",300)),
                "{\"errors\":[{\"type\":\"UNKNOWN\"}]}"}) {
            try(var fixture=new Fixture(payload)) {
                var service=fixture.service("token");
                for(int i=0;i<2;i++) assertEquals(502,assertThrows(ContributionApiException.class,
                        ()->service.getLanguages("octocat","example")).getStatus());
                assertEquals(2,fixture.calls.get());
            }
        }
        try(var fixture=new Fixture("{\"errors\":[{\"type\":\"RATE_LIMITED\"}]}")) {
            assertEquals(429,assertThrows(ContributionApiException.class,
                    ()->fixture.service("token").getLanguages("octocat","example")).getStatus());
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
        GitHubRepositoryLanguageService service(String token) {
            return new GitHubRepositoryLanguageService(RestClient.builder()
                    .baseUrl("http://127.0.0.1:"+server.getAddress().getPort()).build(),
                    GitHubCredentials.local(token),new GitHubRateLimitGuard());
        }
        public void close(){server.stop(0);}
    }
}
