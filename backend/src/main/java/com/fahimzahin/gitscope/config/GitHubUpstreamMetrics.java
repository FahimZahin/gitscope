package com.fahimzahin.gitscope.config;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.io.IOException;
import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.stereotype.Component;

/** Instrument actual outbound requests to response headers, without URL, user or token tags. */
@Component
public class GitHubUpstreamMetrics implements ClientHttpRequestInterceptor {
    private final MeterRegistry registry;

    public GitHubUpstreamMetrics(MeterRegistry registry) {
        this.registry = registry;
    }

    @Override
    public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution execution) throws IOException {
        String family = "/graphql".equals(request.getURI().getPath()) ? "graphql" : "rest";
        String outcome = "transport_error";
        Timer.Sample sample = Timer.start(registry);
        ClientHttpResponse response = null;
        try {
            response = execution.execute(request, body);
            int status = response.getStatusCode().value();
            outcome = GitHubRateLimitGuard.isRateLimited(status, response.getHeaders()) ? "rate_limited"
                    : status >= 500 ? "server_error" : status >= 400 ? "client_error"
                    : status >= 200 && status < 300 ? "success" : "other";
            return response;
        } catch (IOException | RuntimeException exception) {
            if (response != null) response.close();
            throw exception;
        } finally {
            sample.stop(Timer.builder("gitscope.github.upstream")
                    .description("GitHub outbound HTTP duration to response headers")
                    .tags("family", family, "outcome", outcome)
                    .register(registry));
        }
    }
}
