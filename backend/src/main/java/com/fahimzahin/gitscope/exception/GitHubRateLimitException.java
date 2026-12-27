package com.fahimzahin.gitscope.exception;

import java.time.Instant;

public final class GitHubRateLimitException extends ContributionApiException {
    private final Instant retryAt;

    public GitHubRateLimitException(Instant retryAt) {
        super(429, "GitHub request limit reached. Please try again after the cooldown.");
        this.retryAt = retryAt;
    }

    public Instant retryAt() {
        return retryAt;
    }
}
