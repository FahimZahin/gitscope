package com.fahimzahin.gitscope.exception;

import com.fahimzahin.gitscope.dto.ApiError;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import java.time.Duration;
import com.fahimzahin.gitscope.persistence.DatabaseException;

import java.time.Instant;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(AdviceException.class)
    public ResponseEntity<ApiError> adviceError(AdviceException exception) {
        return error(exception.status(), exception.getMessage());
    }

    @ExceptionHandler(DatabaseException.class)
    public ResponseEntity<ApiError> databaseError(DatabaseException exception) {
        return error(exception.status(), exception.getMessage());
    }

    @ExceptionHandler(GitHubRateLimitException.class)
    public ResponseEntity<ApiError> githubRateLimit(GitHubRateLimitException exception) {
        long millis = Duration.between(Instant.now(), exception.retryAt()).toMillis();
        long seconds = Math.max(1, (millis + 999) / 1000);
        return ResponseEntity.status(429)
                .header(HttpHeaders.RETRY_AFTER, Long.toString(seconds))
                .header("X-GitScope-Rate-Limit", "github")
                .body(new ApiError(429, exception.getMessage(), Instant.now().toString()));
    }

    @ExceptionHandler(ContributionApiException.class)
    public ResponseEntity<ApiError> contributionError(ContributionApiException exception) {
        return error(exception.getStatus(), exception.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiError> invalidUsername(
            IllegalArgumentException exception
    ) {
        return error(400, "Enter a valid GitHub username.");
    }

    @ExceptionHandler(HttpClientErrorException.class)
    public ResponseEntity<ApiError> githubClientError(
            HttpClientErrorException exception
    ) {
        int status = exception.getStatusCode().value();

        if (status == 404) {
            return error(404, "GitHub user not found.");
        }

        HttpHeaders headers = exception.getResponseHeaders();

        if (GitHubRateLimitGuard.isRateLimited(status, headers)) {
            return githubRateLimit(new GitHubRateLimitException(
                    GitHubRateLimitGuard.retryAt(headers, Instant.now())));
        }

        return error(
                502,
                "GitHub could not process this request."
        );
    }

    @ExceptionHandler(ResourceAccessException.class)
    public ResponseEntity<ApiError> connectionError(
            ResourceAccessException exception
    ) {
        return error(
                503,
                "GitHub is temporarily unavailable."
        );
    }

    @ExceptionHandler({
            RestClientException.class,
            IllegalStateException.class
    })
    public ResponseEntity<ApiError> upstreamError(
            Exception exception
    ) {
        return error(
                502,
                "Unable to retrieve GitHub data."
        );
    }

    private ResponseEntity<ApiError> error(
            int status,
            String message
    ) {
        return ResponseEntity
                .status(status)
                .body(new ApiError(
                        status,
                        message,
                        Instant.now().toString()
                ));
    }
}