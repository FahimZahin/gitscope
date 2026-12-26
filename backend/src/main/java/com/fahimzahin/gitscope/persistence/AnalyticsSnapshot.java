package com.fahimzahin.gitscope.persistence;

import com.fahimzahin.gitscope.dto.DeveloperProfile;
import com.fahimzahin.gitscope.dto.RepositoryOverview;
import com.fahimzahin.gitscope.service.GitHubUsername;
import java.time.Instant;
import java.time.ZoneOffset;

public record AnalyticsSnapshot(String username, String day, String capturedAt,
                                int followers, int following, int publicRepos, int publicGists,
                                Long totalStars, Long totalForks) {
    public static AnalyticsSnapshot capture(DeveloperProfile profile, RepositoryOverview repositories, Instant now) {
        GitHubUsername.normalize(profile.username());
        if (profile.followers() < 0 || profile.following() < 0 || profile.publicRepos() < 0 || profile.publicGists() < 0) {
            throw new IllegalStateException("Invalid profile counts.");
        }
        // A capped or inconsistent repository list cannot establish account-wide totals.
        boolean complete = !repositories.truncated() && repositories.repositories().size() == profile.publicRepos()
                && repositories.repositories().stream().map(repo -> repo.id()).distinct().count() == profile.publicRepos()
                && repositories.repositories().stream().allMatch(repo -> repo.stars() >= 0 && repo.forks() >= 0);
        Long stars = complete ? repositories.repositories().stream().mapToLong(repo -> repo.stars()).sum() : null;
        Long forks = complete ? repositories.repositories().stream().mapToLong(repo -> repo.forks()).sum() : null;
        return new AnalyticsSnapshot(profile.username(), now.atOffset(ZoneOffset.UTC).toLocalDate().toString(),
                now.toString(), profile.followers(), profile.following(), profile.publicRepos(), profile.publicGists(), stars, forks);
    }
}
