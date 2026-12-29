package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.dto.*;
import com.fahimzahin.gitscope.exception.AdviceException;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import static org.junit.jupiter.api.Assertions.*;

class AiRecommendationServiceTests {
    private static final Instant NOW = Instant.parse("2026-12-29T00:00:00Z");

    @Test
    void aggregatesOnlyReviewableOriginalsAndPreservesUnknowns() {
        var facts = facts();
        assertEquals(4, facts.loaded());
        assertEquals(3, facts.original());
        assertEquals(1, facts.archived());
        assertEquals(2, facts.reviewable());
        assertEquals(1, facts.inactive());
        assertEquals(1, facts.unknownPush());
        assertEquals(1, facts.missingDescriptions());
        assertEquals(1, facts.knownBacklogs());
        assertEquals(7L, facts.openItems());
    }

    private RecommendationFacts facts() {
        return RecommendationFacts.from(new RepositoryOverview(List.of(
                repo("never-send-secret-name", false, false, "2026-09-30T00:00:00Z", null, 7),
                repo("other", false, false, "bad-date", "description", null),
                repo("fork", true, false, null, null, 99),
                repo("archive", false, true, null, null, 99)
        ), true), NOW);
    }

    private DeveloperRepository repo(String name, boolean fork, boolean archived, String pushed, String description, Integer open) {
        return new DeveloperRepository(1, name, description, null, 0, 0, null, null, fork, archived, pushed, null, open);
    }

    @Test
    void optionalProviderIsOwnerRestrictedAndBudgeted() throws IOException {
        AtomicInteger calls = new AtomicInteger();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/responses", exchange -> {
            calls.incrementAndGet();
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            assertEquals("Bearer fake-key", exchange.getRequestHeaders().getFirst("Authorization"));
            assertTrue(body.contains("\"store\":false"));
            assertTrue(body.contains("\"max_output_tokens\":750"));
            assertFalse(body.contains("never-send-secret-name"));
            assertFalse(body.contains("example-owner"));
            byte[] bytes = """
                    {"status":"completed","output":[{"type":"reasoning"},{"type":"message","role":"assistant","content":[{"type":"output_text","text":"Review open work."}]}]}
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var output = exchange.getResponseBody()) { output.write(bytes); }
        });
        server.start();
        try {
            var client = RestClient.builder().baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build();
            var clock = Clock.fixed(NOW, ZoneOffset.UTC);
            var disabled = new AiRecommendationService("", "example-owner", "gpt-6.1-terra", client, clock);
            assertFalse(disabled.enabledFor("example-owner", "example-owner"));
            var service = new AiRecommendationService("fake-key", "example-owner", "gpt-6.1-terra", client, clock);
            assertFalse(service.enabledFor("another", "example-owner"));
            assertThrows(AdviceException.class, () -> service.generate("example-owner", "other", facts()));
            assertEquals(0, calls.get());
            for (int i = 0; i < 10; i++) assertEquals("Review open work.", service.generate("EXAMPLE-OWNER", "example-owner", facts()));
            assertThrows(AdviceException.class, () -> service.generate("example-owner", "example-owner", facts()));
            assertEquals(10, calls.get());
        } finally { server.stop(0); }
    }

    @Test
    void rejectsIncompleteOrNonTextResponses() {
        assertThrows(AdviceException.class, () -> AiRecommendationService.extract(new AiRecommendationService.Response("incomplete", List.of())));
        assertThrows(AdviceException.class, () -> AiRecommendationService.extract(new AiRecommendationService.Response("completed", List.of())));
    }
}
