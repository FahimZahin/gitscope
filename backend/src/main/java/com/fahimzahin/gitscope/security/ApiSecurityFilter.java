package com.fahimzahin.gitscope.security;

import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Limits API admission before controller work, session creation or upstream calls. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class ApiSecurityFilter extends OncePerRequestFilter {
    static final int MAX_BODY_BYTES = 16 * 1024;
    public static final String WEBHOOK_PATH = "/api/webhooks/github";
    static final int MAX_WEBHOOK_BYTES = 256 * 1024;
    private static final int MAX_TARGET_CHARS = 4096;
    private final MeterRegistry registry;
    private final boolean hsts;
    private final RequestBudget budget = new RequestBudget();

    public ApiSecurityFilter(MeterRegistry registry, @Value("${gitscope.security.hsts:false}") boolean hsts) {
        this.registry = registry;
        this.hsts = hsts;
    }

    static RequestBudget.Group group(String path) {
        if (path.equals(WEBHOOK_PATH)) return RequestBudget.Group.WEBHOOK;
        if (path.startsWith("/api/v1/github/")) return RequestBudget.Group.ANALYTICS;
        if (path.equals("/api/auth/session")) return RequestBudget.Group.SESSION;
        if (path.startsWith("/api/auth/")) return RequestBudget.Group.OAUTH;
        if (path.equals("/api/saved-profiles") || path.startsWith("/api/saved-profiles/")
                || path.startsWith("/api/analytics-history/") || path.equals("/api/repository-monitor")
                || path.startsWith("/api/repository-monitor/")) return RequestBudget.Group.ACCOUNT;
        return RequestBudget.Group.OTHER;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        if (hsts) response.setHeader("Strict-Transport-Security", "max-age=31536000");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        // Styles need inline declarations for the existing charts; scripts remain same-origin only.
        response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                + "img-src 'self' data: https://*.githubusercontent.com; font-src 'self' data:; connect-src 'self'; "
                + "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
        String raw = request.getRequestURI();
        String path = request.getServletPath();
        if (path == null || path.isEmpty()) path = raw;
        if (!path.startsWith("/api/") && !raw.startsWith("/api/")) {
            chain.doFilter(request, response);
            return;
        }
        response.setHeader("Cache-Control", "no-store");
        RequestBudget.Group group = group(path);
        // Forwarded headers are deliberately not trusted. The peer is the socket address.
        int retry = budget.admit(group, request.getRemoteAddr());
        if (retry > 0) {
            response.setHeader("Retry-After", Integer.toString(retry));
            response.setHeader("X-GitScope-Rate-Limit", "application");
            reject(response, group, "rate_limit", 429, "GitScope request limit reached. Try again after the cooldown.");
            return;
        }
        String query = request.getQueryString();
        if ((long) raw.length() + (query == null ? 0 : query.length()) > MAX_TARGET_CHARS) {
            reject(response, group, "target_size", 414, "Request URL is too long.");
            return;
        }
        // GitHub usernames and all API route names are ASCII and never need encoded path segments.
        if (raw.contains("%") || raw.contains(";") || raw.contains("//") || raw.contains("\\")) {
            reject(response, group, "invalid_target", 400, "Invalid API request path.");
            return;
        }
        boolean webhook = WEBHOOK_PATH.equals(path) && WEBHOOK_PATH.equals(raw) && "POST".equals(request.getMethod());
        int bodyLimit = webhook ? MAX_WEBHOOK_BYTES : MAX_BODY_BYTES;
        if (request.getContentLengthLong() > bodyLimit) {
            reject(response, group, "body_size", 413, "Request body is too large.");
            return;
        }
        // Read at most limit+1 bytes, including when the client omitted Content-Length.
        boolean hasBody = request.getContentLengthLong() != 0 || request.getHeader("Transfer-Encoding") != null
                || "PUT".equals(request.getMethod());
        if (!hasBody) {
            chain.doFilter(request, response);
            return;
        }
        String encoding = request.getHeader("Content-Encoding");
        if (encoding != null && !encoding.equalsIgnoreCase("identity")) {
            reject(response, group, "invalid_body", 415, "Encoded request bodies are not supported.");
            return;
        }
        byte[] bytes = request.getInputStream().readNBytes(bodyLimit + 1);
        if (bytes.length > bodyLimit) {
            reject(response, group, "body_size", 413, "Request body is too large.");
            return;
        }
        if (!webhook && bytes.length > 0 && (!"PUT".equals(request.getMethod()) || !path.startsWith("/api/saved-profiles/"))) {
            reject(response, group, "invalid_body", 400, "This API does not accept a request body.");
            return;
        }
        chain.doFilter(new BufferedRequest(request, bytes), response);
    }

    private void reject(HttpServletResponse response, RequestBudget.Group group, String reason, int status, String message)
            throws IOException {
        registry.counter("gitscope.security.rejected", "group", group.name().toLowerCase(Locale.ROOT), "reason", reason).increment();
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        // Only fixed, internal messages are supplied here, never request data.
        response.getWriter().write("{\"status\":" + status + ",\"message\":\"" + message
                + "\",\"timestamp\":\"" + Instant.now() + "\"}");
    }

    private static final class BufferedRequest extends HttpServletRequestWrapper {
        private final byte[] bytes;
        private final ServletInputStream stream;

        BufferedRequest(HttpServletRequest request, byte[] bytes) {
            super(request);
            this.bytes = bytes;
            var buffer = new ByteArrayInputStream(bytes);
            stream = new ServletInputStream() {
                @Override public int read() { return buffer.read(); }
                @Override public int read(byte[] b, int off, int len) { return buffer.read(b, off, len); }
                @Override public boolean isFinished() { return buffer.available() == 0; }
                @Override public boolean isReady() { return true; }
                @Override public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException("Only synchronous requests are supported.");
                }
            };
        }

        @Override public int getContentLength() { return bytes.length; }
        @Override public long getContentLengthLong() { return bytes.length; }
        @Override public ServletInputStream getInputStream() { return stream; }
        @Override public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8));
        }
    }
}
