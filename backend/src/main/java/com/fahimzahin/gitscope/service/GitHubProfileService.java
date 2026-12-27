package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.dto.DeveloperProfile;
import com.fahimzahin.gitscope.dto.GitHubUserResponse;

import com.github.benmanes.caffeine.cache.Cache;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.github.benmanes.caffeine.cache.Caffeine;

import java.time.Duration;

import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class GitHubProfileService {

    private final RestClient githubRestClient;

    private final Cache<String, DeveloperProfile> profileCache =
            Caffeine.newBuilder()
                    .maximumSize(500)
                    .expireAfterWrite(Duration.ofMinutes(5))
                    .recordStats()
                    .build();

    public GitHubProfileService(RestClient githubRestClient) {
        this.githubRestClient = githubRestClient;
    }

    public DeveloperProfile getProfile(String username) {

        String cacheKey = GitHubUsername.normalize(username);

        return profileCache.get(
                GitHubCredentials.cacheKey(cacheKey),
                ignored -> fetchFromGitHub(cacheKey)
        );
    }

    private DeveloperProfile fetchFromGitHub(String username) {

        GitHubUserResponse user = githubRestClient
                .get()
                .uri("/users/{username}", username)
                .retrieve()
                .body(GitHubUserResponse.class);

        if (user == null || user.login() == null) {
            throw new IllegalStateException(
                    "GitHub returned an empty profile."
            );
        }

        String displayName =
                user.name() == null || user.name().isBlank()
                        ? user.login()
                        : user.name();

        return new DeveloperProfile(
                user.login(),
                displayName,
                user.bio(),
                user.location(),
                user.company(),
                user.blog(),
                user.avatarUrl(),
                user.profileUrl(),
                user.publicRepos(),
                user.publicGists(),
                user.followers(),
                user.following(),
                user.createdAt(),
                user.updatedAt()
        );
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, profileCache, "github.profile");
    }
}
