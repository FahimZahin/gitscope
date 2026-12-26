package com.fahimzahin.gitscope.auth;

import com.fahimzahin.gitscope.persistence.AccountStore;
import com.fahimzahin.gitscope.persistence.DatabaseException;
import com.fahimzahin.gitscope.persistence.ProfileSnapshot;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

@RestController
@RequestMapping("/api/auth")
public class GitHubAuthController {
    private static final String PENDING = GitHubAuthController.class.getName() + ".pending";
    private final GitHubCredentials credentials;
    private final AccountStore store;
    private final String clientId;
    private final String clientSecret;
    private final String callback;
    private final RestClient client;

    @org.springframework.beans.factory.annotation.Autowired
    public GitHubAuthController(GitHubCredentials credentials, AccountStore store,
            @Value("${GITSCOPE_GITHUB_CLIENT_ID:}") String clientId,
            @Value("${GITSCOPE_GITHUB_CLIENT_SECRET:}") String clientSecret,
            @Value("${GITSCOPE_GITHUB_CALLBACK_URL:http://127.0.0.1:5174/api/auth/github/callback}") String callback) {
        this(credentials, store, clientId, clientSecret, callback, githubClient());
    }

    GitHubAuthController(GitHubCredentials credentials, AccountStore store, String clientId, String clientSecret,
                         String callback, RestClient client) {
        this.credentials = credentials;
        this.store = store;
        this.clientId = clientId.trim();
        this.clientSecret = clientSecret.trim();
        this.callback = callback;
        this.client = client;
    }

    private static RestClient githubClient() {
        // No redirects: credentials must only go to the two fixed GitHub endpoints.
        var http = java.net.http.HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(java.net.http.HttpClient.Redirect.NEVER).build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(15));
        return RestClient.builder().requestFactory(factory)
                .defaultHeader(HttpHeaders.USER_AGENT, "GitScope").build();
    }

    private boolean configured() {
        return !clientId.isBlank() && !clientSecret.isBlank();
    }

    public record SessionView(boolean configured, boolean authenticated, boolean databaseEnabled, String mode,
                              String username, String name, String avatarUrl, String csrfToken) {}

    @GetMapping("/session")
    public SessionView session() {
        OAuthAccount account = GitHubCredentials.currentAccount();
        return account == null
                ? new SessionView(configured(), false, store.enabled(), credentials.anonymousMode(), null, null, null, null)
                : new SessionView(configured(), true, store.enabled(), "oauth", account.username(), account.name(),
                        account.avatarUrl(), account.csrf());
    }

    @GetMapping("/github/login")
    public ResponseEntity<Void> login(HttpServletRequest request) {
        if (!configured()) return redirect("/?auth=unconfigured");
        var pending = OAuthFlow.Pending.create(Instant.now());
        request.getSession(true).setAttribute(PENDING, pending);
        URI uri = UriComponentsBuilder.fromUriString("https://github.com/login/oauth/authorize")
                .queryParam("client_id", clientId)
                .queryParam("redirect_uri", callback)
                .queryParam("scope", "read:user")
                .queryParam("state", pending.state())
                .queryParam("code_challenge", OAuthFlow.challenge(pending.verifier()))
                .queryParam("code_challenge_method", "S256")
                .queryParam("prompt", "select_account")
                .build().encode().toUri();
        return redirect(uri.toASCIIString());
    }

    @GetMapping("/github/callback")
    public ResponseEntity<Void> callback(HttpServletRequest request,
            @RequestParam(name = "code", required = false) String code,
            @RequestParam(name = "state", required = false) String state,
            @RequestParam(name = "error", required = false) String error) {
        HttpSession session = request.getSession(false);
        if (!configured() || session == null) return redirect("/?auth=failed");
        OAuthFlow.Pending pending;
        synchronized (session) {
            Object value = session.getAttribute(PENDING);
            session.removeAttribute(PENDING);
            pending = value instanceof OAuthFlow.Pending valid ? valid : null;
        }
        if (pending == null || !pending.valid(state, Instant.now()) || error != null
                || code == null || code.isBlank()) return redirect("/?auth=failed");
        try {
            var form = new LinkedMultiValueMap<String, String>();
            form.add("client_id", clientId);
            form.add("client_secret", clientSecret);
            form.add("code", code);
            form.add("redirect_uri", callback);
            form.add("code_verifier", pending.verifier());
            TokenResponse token = client.post().uri("https://github.com/login/oauth/access_token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).accept(MediaType.APPLICATION_JSON)
                    .body(form).retrieve().body(TokenResponse.class);
            if (token == null || token.accessToken() == null || token.accessToken().isBlank()
                    || !"bearer".equalsIgnoreCase(token.tokenType())) return redirect("/?auth=failed");
            GitHubIdentityResponse user = client.get().uri("https://api.github.com/user")
                    .headers(headers -> headers.setBearerAuth(token.accessToken()))
                    .accept(MediaType.APPLICATION_JSON).retrieve().body(GitHubIdentityResponse.class);
            if (user == null || user.id() == null || user.id() <= 0 || user.login() == null) return redirect("/?auth=failed");
            ProfileSnapshot profile = ProfileSnapshot.create(user.login(), user.name(), user.avatarUrl());
            store.recordLogin(user.id(), profile);
            request.changeSessionId();
            session.setAttribute(GitHubCredentials.ACCOUNT,
                    new OAuthAccount(user.id(), token.accessToken(), profile.username(), profile.name(), profile.avatarUrl()));
            return redirect("/?auth=success");
        } catch (DatabaseException exception) {
            return redirect("/?auth=database-unavailable");
        } catch (RestClientException | IllegalArgumentException | IllegalStateException exception) {
            // Never log upstream response bodies, authorization codes or access tokens.
            return redirect("/?auth=failed");
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request,
            @RequestHeader(value = "X-GitScope-CSRF", required = false) String csrf) {
        OAuthAccount account = GitHubCredentials.currentAccount();
        if (account == null || !OAuthFlow.matches(account.csrf(), csrf)) {
            return ResponseEntity.status(403).build();
        }
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
        return ResponseEntity.noContent().build();
    }

    private static ResponseEntity<Void> redirect(String location) {
        return ResponseEntity.status(302).location(URI.create(location)).build();
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record GitHubIdentityResponse(Long id, String login, String name,
                                          @JsonProperty("avatar_url") String avatarUrl) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record TokenResponse(@JsonProperty("access_token") String accessToken,
                                 @JsonProperty("token_type") String tokenType) {}
}
