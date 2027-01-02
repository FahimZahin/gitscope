package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import com.fahimzahin.gitscope.dto.GitHubRepositoryLanguageResponse;
import com.fahimzahin.gitscope.dto.RepositoryLanguageComposition;
import com.fahimzahin.gitscope.exception.ContributionApiException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Service
public class GitHubRepositoryLanguageService {
    private static final int LIMIT = 100;
    private static final String QUERY = """
            query RepositoryLanguageComposition($owner: String!, $name: String!) {
              repository(owner: $owner, name: $name) {
                nameWithOwner isPrivate visibility
                languages(first: 100, orderBy: {field: SIZE, direction: DESC}) {
                  totalCount totalSize pageInfo { hasNextPage }
                  edges { size node { name } }
                }
              }
            }
            """;
    private final RestClient client;
    private final GitHubCredentials credentials;
    private final GitHubRateLimitGuard guard;
    private final Cache<String, RepositoryLanguageComposition> cache = Caffeine.newBuilder()
            .maximumSize(100).expireAfterWrite(Duration.ofMinutes(5)).recordStats().build();

    public GitHubRepositoryLanguageService(RestClient githubRestClient, GitHubCredentials credentials, GitHubRateLimitGuard guard) {
        this.client = githubRestClient;
        this.credentials = credentials;
        this.guard = guard;
    }

    public RepositoryLanguageComposition getLanguages(String owner, String repository) {
        String login = GitHubUsername.normalize(owner);
        if (repository == null || !repository.matches("[A-Za-z0-9_.-]{1,100}")
                || repository.equals(".") || repository.equals("..")) {
            throw new ContributionApiException(400, "Invalid repository name.");
        }
        if (!credentials.authenticated()) {
            throw new ContributionApiException(503, "Repository language analytics require GitHub sign-in or authenticated local backend startup.");
        }
        String name = repository.toLowerCase(Locale.ROOT);
        return cache.get(GitHubCredentials.cacheKey(login + "/" + name), ignored -> fetch(login, name));
    }

    private RepositoryLanguageComposition fetch(String owner, String name) {
        ResponseEntity<GitHubRepositoryLanguageResponse> response;
        try {
            response = client.post().uri("/graphql").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("query", QUERY, "variables", Map.of("owner", owner, "name", name)))
                    .retrieve().toEntity(GitHubRepositoryLanguageResponse.class);
        } catch (HttpClientErrorException.Unauthorized exception) {
            throw new ContributionApiException(503, "GitHub authentication failed. Sign in again.");
        }
        var body = response.getBody();
        if (body == null) throw invalid();
        if (body.errors() != null && !body.errors().isEmpty()) {
            if (body.errors().stream().anyMatch(error -> error != null && "RATE_LIMITED".equals(error.type()))) {
                throw guard.graphQlLimited(response.getHeaders());
            }
            if (body.errors().stream().anyMatch(error -> error != null && "NOT_FOUND".equals(error.type()))) throw notFound();
            throw invalid();
        }
        if (body.data() == null) throw invalid();
        var repo = body.data().repository();
        if (repo == null || !Boolean.FALSE.equals(repo.isPrivate()) || !"PUBLIC".equals(repo.visibility())
                || !(owner + "/" + name).equalsIgnoreCase(repo.nameWithOwner())) throw notFound();
        var languages = repo.languages();
        if (languages == null || languages.totalCount() == null || languages.totalCount() < 0
                || languages.totalSize() == null || languages.totalSize() < 0
                || languages.pageInfo() == null || languages.pageInfo().hasNextPage() == null
                || languages.edges() == null || languages.edges().size() > LIMIT) throw invalid();
        var entries = new ArrayList<RepositoryLanguageComposition.Language>();
        var seen = new HashSet<String>();
        long loadedBytes = 0;
        for (var edge : languages.edges()) {
            if (edge == null || edge.node() == null || edge.node().name() == null
                    || edge.node().name().isBlank() || edge.node().name().length() > 128
                    || !seen.add(edge.node().name().toLowerCase(Locale.ROOT))
                    || edge.size() == null || edge.size() <= 0) throw invalid();
            loadedBytes += edge.size();
            entries.add(new RepositoryLanguageComposition.Language(edge.node().name(), edge.size()));
        }
        boolean truncated = languages.pageInfo().hasNextPage();
        if (entries.size() > languages.totalCount() || loadedBytes > languages.totalSize()
                || (truncated && (entries.size() != LIMIT || entries.size() >= languages.totalCount()
                    || languages.totalSize() - loadedBytes < languages.totalCount() - entries.size()))
                || (!truncated && (entries.size() != languages.totalCount() || loadedBytes != languages.totalSize()))) throw invalid();
        entries.sort(java.util.Comparator.comparingInt(RepositoryLanguageComposition.Language::bytes).reversed()
                .thenComparing(RepositoryLanguageComposition.Language::name));
        return new RepositoryLanguageComposition(Instant.now().toString(), languages.totalCount(), languages.totalSize(),
                truncated, List.copyOf(entries));
    }

    private ContributionApiException invalid() {
        return new ContributionApiException(502, "GitHub returned invalid or incomplete repository language data.");
    }

    private ContributionApiException notFound() {
        return new ContributionApiException(404, "Public repository not found.");
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.repository.languages");
    }
}
