package com.fahimzahin.gitscope.security;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import static org.junit.jupiter.api.Assertions.*;

class ApiSecurityFilterTests {
    @Test
    void ignoresSpoofedForwardingHeadersAndNeverCreatesSessionsForRejectedRequests() throws Exception {
        var registry = new SimpleMeterRegistry();
        var filter = new ApiSecurityFilter(registry, false);
        var calls = new AtomicInteger();
        for (int i = 0; i < 21; i++) {
            var request = new MockHttpServletRequest("GET", "/api/auth/github/login");
            request.setRemoteAddr("192.0.2.10");
            request.addHeader("X-Forwarded-For", "198.51.100." + i);
            var response = new MockHttpServletResponse();
            filter.doFilter(request, response, (req, res) -> calls.incrementAndGet());
            assertNull(request.getSession(false));
            if (i == 20) {
                assertEquals(429, response.getStatus());
                assertEquals("application", response.getHeader("X-GitScope-Rate-Limit"));
                assertTrue(Integer.parseInt(response.getHeader("Retry-After")) > 0);
                assertEquals("no-store", response.getHeader("Cache-Control"));
                assertTrue(response.getContentAsString().contains("GitScope request limit"));
            } else assertEquals(200, response.getStatus());
        }
        assertEquals(20, calls.get());
        assertEquals(1.0, registry.get("gitscope.security.rejected").tags("group", "oauth", "reason", "rate_limit").counter().count());
        registry.close();
    }

    @Test
    void boundsDeclaredAndUnknownLengthBodiesAndPreservesValidBookmarkJson() throws Exception {
        var registry = new SimpleMeterRegistry();
        var filter = new ApiSecurityFilter(registry, false);
        for (boolean unknownLength : new boolean[]{false, true}) {
            var oversized = new MockHttpServletRequest("PUT", "/api/saved-profiles/octocat") {
                @Override public long getContentLengthLong() {
                    return unknownLength ? -1 : super.getContentLengthLong();
                }
            };
            oversized.setContent(new byte[ApiSecurityFilter.MAX_BODY_BYTES + 1]);
            if (unknownLength) oversized.addHeader("Transfer-Encoding", "chunked");
            var response = new MockHttpServletResponse();
            filter.doFilter(oversized, response, (req, res) -> fail("Oversized body reached controller"));
            assertEquals(413, response.getStatus());
        }
        var request = new MockHttpServletRequest("PUT", "/api/saved-profiles/octocat");
        byte[] json = "{\"name\":\"Octocat\"}".getBytes(StandardCharsets.UTF_8);
        request.setContent(json);
        request.setContentType("application/json");
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> assertArrayEquals(json, req.getInputStream().readAllBytes()));
        assertEquals(200, response.getStatus());
        registry.close();
    }

    @Test
    void rejectsAmbiguousPathsAndProtectsHealthWithoutThrottlingIt() throws Exception {
        var registry = new SimpleMeterRegistry();
        var filter = new ApiSecurityFilter(registry, true);
        var invalid = new MockHttpServletRequest("GET", "/api/auth;ignored/github/login");
        var response = new MockHttpServletResponse();
        filter.doFilter(invalid, response, (req, res) -> fail("Ambiguous path reached controller"));
        assertEquals(400, response.getStatus());
        for (int i = 0; i < 130; i++) {
            var health = new MockHttpServletRequest("GET", "/actuator/health");
            var healthResponse = new MockHttpServletResponse();
            filter.doFilter(health, healthResponse, (req, res) -> {});
            assertEquals(200, healthResponse.getStatus());
            assertEquals("DENY", healthResponse.getHeader("X-Frame-Options"));
            assertEquals("max-age=31536000", healthResponse.getHeader("Strict-Transport-Security"));
            assertTrue(healthResponse.getHeader("Content-Security-Policy").contains("frame-ancestors 'none'"));
        }
        registry.close();
    }
    @Test
    void admitsRawWebhookBytesOnlyOnExactPostRouteAndEnforcesSeparateCap() throws Exception {
        var filter = new ApiSecurityFilter(new SimpleMeterRegistry(), false);
        byte[] body = new byte[ApiSecurityFilter.MAX_BODY_BYTES + 1];
        var request = new MockHttpServletRequest("POST", ApiSecurityFilter.WEBHOOK_PATH);
        request.setContent(body);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) -> assertArrayEquals(body, req.getInputStream().readAllBytes()));
        assertEquals(200, response.getStatus());
        var tooLarge = new MockHttpServletRequest("POST", ApiSecurityFilter.WEBHOOK_PATH) {
            @Override public long getContentLengthLong() { return -1; }
        };
        tooLarge.setContent(new byte[ApiSecurityFilter.MAX_WEBHOOK_BYTES + 1]);
        tooLarge.addHeader("Transfer-Encoding", "chunked");
        var rejected = new MockHttpServletResponse();
        filter.doFilter(tooLarge, rejected, (req, res) -> fail("Oversize webhook reached handler"));
        assertEquals(413, rejected.getStatus());
        var other = new MockHttpServletRequest("POST", "/api/webhooks/github/other");
        other.setContent(body);
        var otherResponse = new MockHttpServletResponse();
        filter.doFilter(other, otherResponse, (req, res) -> fail("Body limit bypass"));
        assertEquals(413, otherResponse.getStatus());
    }
}
