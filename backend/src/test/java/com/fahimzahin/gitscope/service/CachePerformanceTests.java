package com.fahimzahin.gitscope.service;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import com.fahimzahin.gitscope.dto.DeveloperProfile;
import static org.junit.jupiter.api.Assertions.*;

class CachePerformanceTests {
    @Test
    void simultaneousProfileMissesShareOneUpstreamCall() throws Exception {
        var calls = new AtomicInteger();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/users/octocat", exchange -> {
            calls.incrementAndGet();
            byte[] data = "{\"id\":1,\"login\":\"octocat\",\"public_repos\":0,\"public_gists\":0,\"followers\":0,\"following\":0}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, data.length);
            try (var out = exchange.getResponseBody()) { out.write(data); }
        });
        server.start();
        try (var workers = Executors.newFixedThreadPool(8)) {
            var service = new GitHubProfileService(RestClient.builder()
                    .baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build());
            var barrier = new CyclicBarrier(8);
            var futures = new ArrayList<Future<DeveloperProfile>>();
            for (int i = 0; i < 8; i++) {
                String name = i % 2 == 0 ? "Octocat" : "octocat";
                futures.add(workers.submit(() -> {
                    barrier.await(5, TimeUnit.SECONDS);
                    return service.getProfile(name);
                }));
            }
            var first = futures.getFirst().get(10, TimeUnit.SECONDS);
            for (var future : futures) assertSame(first, future.get(10, TimeUnit.SECONDS));
            assertEquals(1, calls.get());
            for (int i = 0; i < 32; i++) assertSame(first, service.getProfile("OCTOCAT"));
            assertEquals(1, calls.get());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void failedUpstreamResponseDoesNotPoisonCache() throws Exception {
        var calls = new AtomicInteger();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/users/octocat", exchange -> {
            if (calls.incrementAndGet() == 1) {
                exchange.sendResponseHeaders(503, -1);
                exchange.close();
                return;
            }
            byte[] data = "{\"id\":1,\"login\":\"octocat\",\"public_repos\":0,\"public_gists\":0,\"followers\":0,\"following\":0}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, data.length);
            try (var out = exchange.getResponseBody()) { out.write(data); }
        });
        server.start();
        try {
            var service = new GitHubProfileService(RestClient.builder()
                    .baseUrl("http://127.0.0.1:" + server.getAddress().getPort()).build());
            assertThrows(RestClientException.class, () -> service.getProfile("octocat"));
            assertEquals("octocat", service.getProfile("Octocat").username());
            service.getProfile("octocat");
            assertEquals(2, calls.get());
        } finally {
            server.stop(0);
        }
    }
}
