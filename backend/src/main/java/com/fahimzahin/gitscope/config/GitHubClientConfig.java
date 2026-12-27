package com.fahimzahin.gitscope.config;

import java.time.Duration;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
public class GitHubClientConfig {

    @Bean
    public RestClient githubRestClient(
            GitHubCredentials credentials, GitHubRateLimitGuard rateLimitGuard, GitHubUpstreamMetrics upstreamMetrics
    ) {

        JdkClientHttpRequestFactory factory =
                new JdkClientHttpRequestFactory(java.net.http.HttpClient.newBuilder()
                        .connectTimeout(Duration.ofSeconds(5))
                        .followRedirects(java.net.http.HttpClient.Redirect.NEVER).build());

        factory.setReadTimeout(Duration.ofSeconds(15));

        RestClient.Builder builder = RestClient.builder()
                .baseUrl("https://api.github.com")
                .requestFactory(factory)
                .defaultHeader(
                        HttpHeaders.ACCEPT,
                        "application/vnd.github+json"
                )
                .defaultHeader(
                        HttpHeaders.USER_AGENT,
                        "GitScope"
                );

        builder.requestInterceptor((request, body, execution) -> {
            String token = credentials.token();
            if (!token.isBlank()) request.getHeaders().setBearerAuth(token);
            return execution.execute(request, body);
        });

        builder.requestInterceptor(rateLimitGuard);
        // Only actual network requests pass through this interceptor.
        builder.requestInterceptor(upstreamMetrics);
        return builder.build();
    }
}