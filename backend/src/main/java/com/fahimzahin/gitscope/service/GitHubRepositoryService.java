package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.dto.DeveloperRepository;
import com.fahimzahin.gitscope.dto.GitHubRepositoryResponse;
import com.fahimzahin.gitscope.dto.RepositoryOverview;
import com.github.benmanes.caffeine.cache.Cache;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.github.benmanes.caffeine.cache.Caffeine;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class GitHubRepositoryService {

    private static final int MAX_PAGES = 3;
    private static final int PAGE_SIZE = 100;

    private final RestClient githubRestClient;
    private final Cache<String, RepositoryOverview> cache = Caffeine.newBuilder()
            .maximumSize(100)
            .expireAfterWrite(Duration.ofMinutes(5))
            .recordStats()
            .build();

    public GitHubRepositoryService(RestClient githubRestClient) {
        this.githubRestClient = githubRestClient;
    }

    public RepositoryOverview getRepositories(String username) {
        String login = GitHubUsername.normalize(username);
        return cache.get(GitHubCredentials.cacheKey(login), ignored -> fetchRepositories(login));
    }

    private RepositoryOverview fetchRepositories(String username) {
        List<DeveloperRepository> repositories = new ArrayList<>();
        boolean hasNext = false;

        for (int page = 1; page <= MAX_PAGES; page++) {
            int currentPage = page;
            ResponseEntity<List<GitHubRepositoryResponse>> response = githubRestClient
                    .get()
                    .uri(builder -> builder
                            .path("/users/{username}/repos")
                            .queryParam("type", "owner")
                            .queryParam("sort", "updated")
                            .queryParam("direction", "desc")
                            .queryParam("per_page", PAGE_SIZE)
                            .queryParam("page", currentPage)
                            .build(username))
                    .retrieve()
                    .toEntity(new ParameterizedTypeReference<List<GitHubRepositoryResponse>>() {});

            List<GitHubRepositoryResponse> body = response.getBody();
            if (body == null) {
                throw new IllegalStateException("GitHub returned an empty repository response.");
            }

            for (GitHubRepositoryResponse repository : body) {
                if (!repository.privateRepository() && (repository.visibility() == null || "public".equals(repository.visibility()))) {
                    repositories.add(new DeveloperRepository(
                            repository.id(), repository.name(), repository.description(),
                            repository.language(), repository.stars(), repository.forks(),
                            repository.createdAt(), repository.updatedAt(), repository.fork(), repository.archived(),
                            repository.pushedAt(), repository.issuesEnabled(),
                            repository.openItems() != null && repository.openItems() >= 0 ? repository.openItems() : null
                    ));
                }
            }

            hasNext = response.getHeaders().getOrEmpty("Link").stream()
                    .anyMatch(link -> link.contains("rel=\"next\""));
            if (!hasNext) break;
        }

        return new RepositoryOverview(List.copyOf(repositories), hasNext);
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.repositories");
    }
}
