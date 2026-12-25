package com.fahimzahin.gitscope.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Component
public class GitHubCredentials {
    static final String ACCOUNT = GitHubCredentials.class.getName() + ".account";
    private static final String SNAPSHOT = ACCOUNT + ".snapshot";
    private final String localToken;
    private final boolean oauthRequested;

    public GitHubCredentials(
            @Value("${GITSCOPE_GITHUB_TOKEN:}") String localToken,
            @Value("${GITSCOPE_GITHUB_CLIENT_ID:}") String clientId,
            @Value("${GITSCOPE_GITHUB_CLIENT_SECRET:}") String clientSecret) {
        this.localToken = localToken.trim();
        this.oauthRequested = !clientId.isBlank() || !clientSecret.isBlank();
    }

    public static GitHubCredentials local(String token) {
        return new GitHubCredentials(token == null ? "" : token, "", "");
    }

    public String token() {
        OAuthAccount account = currentAccount();
        return oauthRequested ? (account == null ? "" : account.token()) : localToken;
    }

    public boolean authenticated() {
        return !token().isBlank();
    }

    public String anonymousMode() {
        return oauthRequested ? "anonymous" : localToken.isBlank() ? "anonymous" : "local";
    }

    public static String cacheKey(String username) {
        OAuthAccount account = currentAccount();
        return (account == null ? "default" : account.namespace()) + ":" + username;
    }

    static OAuthAccount currentAccount() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) {
            return null;
        }
        HttpServletRequest request = attributes.getRequest();
        // Keep the cache namespace and the outgoing credentials consistent within one request,
        // even if another tab signs out while an API call is in progress.
        Object snapshot = request.getAttribute(SNAPSHOT);
        if (snapshot != null) return snapshot instanceof OAuthAccount account ? account : null;
        OAuthAccount account = null;
        try {
            HttpSession session = request.getSession(false);
            if (session != null && session.getAttribute(ACCOUNT) instanceof OAuthAccount value) account = value;
        } catch (IllegalStateException ignored) {
            // The session was invalidated concurrently.
        }
        request.setAttribute(SNAPSHOT, account == null ? Boolean.FALSE : account);
        return account;
    }
}
