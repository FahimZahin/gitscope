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

class GitHubRepositoryMetadataServiceTests {
    private static String response(String visibility, String license, int count, boolean truncated, String nodes) {
        return """
                {"data":{"repository":{"nameWithOwner":"Octocat/Example","isPrivate":%s,"visibility":"%s",
                "licenseInfo":%s,"defaultBranchRef":{"name":"main"},"homepageUrl":"https://example.org",
                "isEmpty":false,"isTemplate":true,"hasIssuesEnabled":true,"hasPullRequestsEnabled":true,
                "hasWikiEnabled":false,"hasDiscussionsEnabled":false,
                "repositoryTopics":{"totalCount":%d,"pageInfo":{"hasNextPage":%s},"nodes":[%s]}}}}
                """.formatted(!visibility.equals("PUBLIC"),visibility,license,count,truncated,nodes);
    }
    private static String topic(String name) {
        return "{\"topic\":{\"name\":\""+name+"\"}}";
    }
    private static final String LICENSE="{\"name\":\"MIT License\",\"spdxId\":\"MIT\",\"pseudoLicense\":false}";
    private static String complete() {
        return response("PUBLIC",LICENSE,2,false,topic("spring")+","+topic("java"));
    }

    @Test
    void mapsLicenseBranchSettingsAndTopicsWithCaseInsensitiveCaching() throws IOException {
        try(var fixture=new Fixture(complete())) {
            var service=fixture.service("token");
            var data=service.getMetadata("Octocat","Example");
            assertEquals("MIT",data.license().spdxId());
            assertEquals("main",data.defaultBranch());
            assertEquals("https://example.org",data.homepage());
            assertTrue(data.template());
            assertFalse(data.wikiEnabled());
            assertEquals(java.util.List.of("java","spring"),data.topics());
            assertSame(data,service.getMetadata("octocat","example"));
            assertEquals(1,fixture.calls.get());
            assertTrue(fixture.request.get().contains("repositoryTopics(first: 20)"));
        }
    }

    @Test
    void preservesMissingLicenseAndTruncatedTopics() throws IOException {
        try(var fixture=new Fixture(response("PUBLIC","null",0,false,"").replace("{\"name\":\"main\"}","null"))) {
            var data=fixture.service("token").getMetadata("octocat","example");
            assertNull(data.license());
            assertNull(data.defaultBranch());
            assertTrue(data.topics().isEmpty());
        }
        String topics=java.util.stream.IntStream.range(0,20).mapToObj(i->topic("topic-"+i)).collect(java.util.stream.Collectors.joining(","));
        try(var fixture=new Fixture(response("PUBLIC",LICENSE,21,true,topics))) {
            var data=fixture.service("token").getMetadata("octocat","example");
            assertEquals(20,data.topics().size());
            assertTrue(data.topicsTruncated());
            assertEquals(21,data.topicCount());
        }
    }

    @Test
    void rejectsPrivateAndMismatchedIdentityAndInvalidRequests() throws IOException {
        for(String payload:new String[]{response("PRIVATE","null",0,false,""),response("INTERNAL","null",0,false,""),
                complete().replace("Octocat/Example","Other/Example")}) {
            try(var fixture=new Fixture(payload)) {
                var service=fixture.service("token");
                for(int i=0;i<2;i++) assertEquals(404,assertThrows(ContributionApiException.class,
                        ()->service.getMetadata("octocat","example")).getStatus());
                assertEquals(2,fixture.calls.get());
            }
        }
        try(var fixture=new Fixture(complete())) {
            assertEquals(503,assertThrows(ContributionApiException.class,()->fixture.service("").getMetadata("octocat","example")).getStatus());
            assertEquals(400,assertThrows(ContributionApiException.class,()->fixture.service("token").getMetadata("octocat","../unsafe")).getStatus());
            assertEquals(0,fixture.calls.get());
        }
    }

    @Test
    void rejectsMalformedFlagsCountsDuplicatesAndGraphqlErrors() throws IOException {
        for(String payload:new String[]{complete().replace("\"hasWikiEnabled\":false","\"hasWikiEnabled\":null"),
                response("PUBLIC",LICENSE,2,false,topic("java")+","+topic("JAVA")),
                response("PUBLIC",LICENSE,2,false,topic("java")),
                response("PUBLIC",LICENSE,21,true,topic("java")),
                complete().replace("\"pseudoLicense\":false","\"pseudoLicense\":null"),
                "{\"errors\":[{\"type\":\"UNKNOWN\"}]}"}) {
            try(var fixture=new Fixture(payload)) {
                var service=fixture.service("token");
                for(int i=0;i<2;i++) assertEquals(502,assertThrows(ContributionApiException.class,
                        ()->service.getMetadata("octocat","example")).getStatus());
                assertEquals(2,fixture.calls.get());
            }
        }
        try(var fixture=new Fixture("{\"errors\":[{\"type\":\"RATE_LIMITED\"}]}")) {
            assertEquals(429,assertThrows(ContributionApiException.class,
                    ()->fixture.service("token").getMetadata("octocat","example")).getStatus());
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
        GitHubRepositoryMetadataService service(String token) {
            return new GitHubRepositoryMetadataService(RestClient.builder()
                    .baseUrl("http://127.0.0.1:"+server.getAddress().getPort()).build(),
                    GitHubCredentials.local(token),new GitHubRateLimitGuard());
        }
        public void close(){server.stop(0);}
    }
}
