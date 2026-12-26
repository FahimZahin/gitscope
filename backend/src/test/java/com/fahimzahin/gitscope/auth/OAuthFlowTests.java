package com.fahimzahin.gitscope.auth;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import static org.junit.jupiter.api.Assertions.*;

class OAuthFlowTests {
    @Test
    void generatesIndependentStateAndVerifierAndValidatesExpiry() {
        Instant now = Instant.parse("2026-01-01T00:00:00Z");
        var pending = OAuthFlow.Pending.create(now);
        assertEquals(43, pending.state().length());
        assertEquals(43, pending.verifier().length());
        assertNotEquals(pending.state(), pending.verifier());
        assertTrue(pending.valid(pending.state(), now.plusSeconds(599)));
        assertFalse(pending.valid(pending.state(), now.plusSeconds(600)));
        assertFalse(pending.valid("wrong", now));
        assertFalse(pending.valid(null, now));
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
                OAuthFlow.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"));
    }

    @Test
    void oauthModeDoesNotLeakLocalTokenAndSeparatesSessionCaches() {
        var credentials = new GitHubCredentials("local-token", "id", "secret");
        var first = new MockHttpServletRequest();
        var second = new MockHttpServletRequest();
        first.getSession().setAttribute(GitHubCredentials.ACCOUNT, new OAuthAccount(42, "token-a", "octocat", null, null));
        second.getSession().setAttribute(GitHubCredentials.ACCOUNT, new OAuthAccount(42, "token-b", "octocat", null, null));
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(first));
            assertEquals("token-a", credentials.token());
            var key = GitHubCredentials.cacheKey("octocat");
            assertFalse(key.contains("token-a"));
            first.getSession().invalidate();
            assertEquals("token-a", credentials.token()); // in-flight snapshot
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(second));
            assertEquals("token-b", credentials.token());
            assertNotEquals(key, GitHubCredentials.cacheKey("octocat"));
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
            assertFalse(credentials.authenticated());
            assertNotEquals(key, GitHubCredentials.cacheKey("octocat"));
            assertEquals("local-token", GitHubCredentials.local("local-token").token());
            assertFalse(new GitHubCredentials("local-token", "id", "").authenticated());
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }

    @Test
    void rejectsCallbackWithoutStateAndLogoutWithoutCsrf() {
        var credentials = new GitHubCredentials("", "id", "secret");
        var controller = new GitHubAuthController(credentials, new com.fahimzahin.gitscope.persistence.AccountStore("", "", ""), "id", "secret",
                "http://127.0.0.1:5174/api/auth/github/callback");
        var request = new MockHttpServletRequest();
        assertEquals("/?auth=failed", controller.callback(request, "code", "state", null).getHeaders().getLocation().toString());
        var login = controller.login(request);
        assertEquals(302, login.getStatusCode().value());
        assertTrue(login.getHeaders().getLocation().toString().contains("code_challenge_method=S256"));
        assertEquals("/?auth=failed", controller.callback(request, "code", "invalid", null).getHeaders().getLocation().toString());
        var account = new OAuthAccount(42, "secret-token", "octocat", "Octocat", null);
        request.getSession().setAttribute(GitHubCredentials.ACCOUNT, account);
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            assertTrue(controller.session().authenticated());
            assertEquals("octocat", controller.session().username());
            assertFalse(controller.session().toString().contains("secret-token"));
            assertEquals(403, controller.logout(request, "invalid").getStatusCode().value());
            assertEquals(204, controller.logout(request, account.csrf()).getStatusCode().value());
            assertNull(request.getSession(false));
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }
    @Test
    void exchangesCodeOnceWithVerifierAndRotatesSession() {
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        var client = org.springframework.web.client.RestClient.builder()
                .requestInterceptor((request, body, execution) -> {
                    int call = calls.incrementAndGet();
                    String json;
                    if (call == 1) {
                        assertEquals("https://github.com/login/oauth/access_token", request.getURI().toString());
                        String form = new String(body, java.nio.charset.StandardCharsets.UTF_8);
                        assertTrue(form.contains("code=example-code"));
                        assertTrue(form.contains("code_verifier="));
                        json = "{\"access_token\":\"server-only-token\",\"token_type\":\"bearer\"}";
                    } else {
                        assertEquals("https://api.github.com/user", request.getURI().toString());
                        assertEquals("Bearer server-only-token", request.getHeaders().getFirst("Authorization"));
                        json = "{\"id\":42,\"login\":\"octocat\",\"name\":\"Octocat\"}";
                    }
                    var response = new org.springframework.mock.http.client.MockClientHttpResponse(
                            json.getBytes(java.nio.charset.StandardCharsets.UTF_8), org.springframework.http.HttpStatus.OK);
                    response.getHeaders().setContentType(org.springframework.http.MediaType.APPLICATION_JSON);
                    return response;
                }).build();
        var credentials = new GitHubCredentials("", "id", "secret");
        var controller = new GitHubAuthController(credentials, new com.fahimzahin.gitscope.persistence.AccountStore("", "", ""), "id", "secret",
                "http://127.0.0.1:5174/api/auth/github/callback", client);
        var request = new MockHttpServletRequest();
        var location = controller.login(request).getHeaders().getLocation();
        String state = org.springframework.web.util.UriComponentsBuilder.fromUri(location).build().getQueryParams().getFirst("state");
        String before = request.getSession().getId();
        assertEquals("/?auth=success", controller.callback(request, "example-code", state, null).getHeaders().getLocation().toString());
        assertNotEquals(before, request.getSession().getId());
        assertEquals("/?auth=failed", controller.callback(request, "example-code", state, null).getHeaders().getLocation().toString());
        assertEquals(2, calls.get());
        try {
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            assertEquals("server-only-token", credentials.token());
            assertTrue(controller.session().authenticated());
            assertFalse(controller.session().toString().contains("server-only-token"));
        } finally {
            RequestContextHolder.resetRequestAttributes();
        }
    }
}
