package com.fahimzahin.gitscope.config;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.exception.GitHubRateLimitException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.io.IOException;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.stereotype.Component;

/** Bounded, process-local embargoes by login namespace and API family. No tokens are stored. */
@Component
public class GitHubRateLimitGuard implements ClientHttpRequestInterceptor {
    private final Clock clock;
    private final MeterRegistry metrics;
    private final Cache<String, Instant> cooldowns = Caffeine.newBuilder()
            .maximumSize(1000).expireAfterWrite(Duration.ofDays(1)).build();

    public GitHubRateLimitGuard() {
        this(Clock.systemUTC(), null);
    }

    @Autowired
    public GitHubRateLimitGuard(MeterRegistry metrics) {
        this(Clock.systemUTC(), metrics);
    }

    GitHubRateLimitGuard(Clock clock) {
        this(clock, null);
    }

    private GitHubRateLimitGuard(Clock clock, MeterRegistry metrics) {
        this.clock = clock;
        this.metrics = metrics;
    }

    private void count(String family, String event) {
        if (metrics != null) metrics.counter("gitscope.github.cooldown", "family", family, "event", event).increment();
    }

    public static boolean exhausted(HttpHeaders headers) {
        return headers != null && "0".equals(headers.getFirst("X-RateLimit-Remaining"));
    }

    public static boolean isRateLimited(int status, HttpHeaders headers) {
        return status == 429 || (status == 403 && headers != null
                && (exhausted(headers) || headers.getFirst(HttpHeaders.RETRY_AFTER) != null));
    }

    /** Honor both valid hints; absent or unusable hints receive a conservative one-minute delay. */
    public static Instant retryAt(HttpHeaders headers, Instant now) {
        Instant deadline = null;
        if (headers != null) {
            String retry = headers.getFirst(HttpHeaders.RETRY_AFTER);
            if (retry != null) {
                try {
                    deadline = now.plusSeconds(Long.parseLong(retry.trim()));
                } catch (RuntimeException ignored) {
                    try {
                        deadline = ZonedDateTime.parse(retry, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
                    } catch (RuntimeException invalid) {
                        deadline = null;
                    }
                }
            }
            if (exhausted(headers)) {
                try {
                    Instant reset = Instant.ofEpochSecond(Long.parseLong(headers.getFirst("X-RateLimit-Reset")));
                    if (deadline == null || reset.isAfter(deadline)) deadline = reset;
                } catch (RuntimeException ignored) {
                    // No usable reset timestamp.
                }
            }
        }
        if (deadline == null || !deadline.isAfter(now)) return now.plusSeconds(60);
        Instant maximum = now.plus(Duration.ofDays(1));
        return deadline.isAfter(maximum) ? maximum : deadline;
    }

    void check(String key) {
        Instant deadline = cooldowns.getIfPresent(key);
        if (deadline != null && deadline.isAfter(clock.instant())) {
            count(key.endsWith(":graphql") ? "graphql" : "rest", "blocked");
            throw new GitHubRateLimitException(deadline);
        }
    }

    private Instant record(String key, HttpHeaders headers) {
        Instant proposed = retryAt(headers, clock.instant());
        return cooldowns.asMap().merge(key, proposed, (old, next) -> old.isAfter(next) ? old : next);
    }

    // GraphQL can report RATE_LIMITED in an HTTP 200 response body.
    public GitHubRateLimitException graphQlLimited(HttpHeaders headers) {
        count("graphql", "rate_limited");
        return new GitHubRateLimitException(record(GitHubCredentials.cacheKey("graphql"), headers));
    }

    @Override
    public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution execution) throws IOException {
        String family = "/graphql".equals(request.getURI().getPath()) ? "graphql" : "rest";
        String key = GitHubCredentials.cacheKey(family);
        check(key);
        ClientHttpResponse response = execution.execute(request, body);
        int status;
        try {
            status = response.getStatusCode().value();
        } catch (IOException exception) {
            response.close();
            throw exception;
        }
        HttpHeaders headers = response.getHeaders();
        if (isRateLimited(status, headers)) {
            count(family, "rate_limited");
            Instant retry = record(key, headers);
            response.close();
            throw new GitHubRateLimitException(retry);
        }
        // The final successful response is still delivered and can be cached.
        if (status >= 200 && status < 300 && exhausted(headers)) {
            count(family, "exhausted");
            record(key, headers);
        }
        return response;
    }
}
