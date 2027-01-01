package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import com.fahimzahin.gitscope.dto.GitHubRepositoryReleaseResponse;
import com.fahimzahin.gitscope.dto.RepositoryReleaseHistory;
import com.fahimzahin.gitscope.exception.ContributionApiException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.cache.CaffeineCacheMetrics;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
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
public class GitHubRepositoryReleaseService {
    private static final int LIMIT = 30;
    private static final String QUERY = """
            query RepositoryReleaseHistory($owner: String!, $name: String!) {
              repository(owner: $owner, name: $name) {
                nameWithOwner isPrivate visibility
                releases(first: 30, orderBy: {field: CREATED_AT, direction: DESC}) {
                  pageInfo { hasNextPage }
                  nodes {
                    tagName name publishedAt isDraft isPrerelease
                    releaseAssets(first: 1) { totalCount }
                  }
                }
              }
            }
            """;
    private final RestClient client;
    private final GitHubCredentials credentials;
    private final GitHubRateLimitGuard guard;
    private final Cache<String, RepositoryReleaseHistory> cache = Caffeine.newBuilder()
            .maximumSize(100).expireAfterWrite(Duration.ofMinutes(5)).recordStats().build();

    public GitHubRepositoryReleaseService(RestClient githubRestClient, GitHubCredentials credentials, GitHubRateLimitGuard guard) {
        this.client = githubRestClient;
        this.credentials = credentials;
        this.guard = guard;
    }

    public RepositoryReleaseHistory getReleases(String owner, String repository) {
        String login = GitHubUsername.normalize(owner);
        if (repository == null || !repository.matches("[A-Za-z0-9_.-]{1,100}")
                || repository.equals(".") || repository.equals("..")) {
            throw new ContributionApiException(400, "Invalid repository name.");
        }
        if (!credentials.authenticated()) {
            throw new ContributionApiException(503, "Repository release analytics require GitHub sign-in or authenticated local backend startup.");
        }
        String name = repository.toLowerCase(Locale.ROOT);
        return cache.get(GitHubCredentials.cacheKey(login + "/" + name), ignored -> fetch(login, name));
    }

    private RepositoryReleaseHistory fetch(String owner, String name) {
        ResponseEntity<GitHubRepositoryReleaseResponse> response;
        try {
            response = client.post().uri("/graphql").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("query", QUERY, "variables", Map.of("owner", owner, "name", name)))
                    .retrieve().toEntity(GitHubRepositoryReleaseResponse.class);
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
        var releases = repo.releases();
        if (releases == null || releases.pageInfo() == null || releases.pageInfo().hasNextPage() == null
                || releases.nodes() == null || releases.nodes().size() > LIMIT) throw invalid();
        var entries = new ArrayList<RepositoryReleaseHistory.Entry>();
        var seen = new HashSet<String>();
        for (var node : releases.nodes()) {
            if (node == null || node.isDraft() == null) throw invalid();
            // Authenticated owners may see drafts. Never expose their names, tags or asset counts.
            if (node.isDraft()) continue;
            if (node.tagName() == null || node.tagName().isBlank() || node.tagName().length() > 1024
                    || !seen.add(node.tagName()) || node.isPrerelease() == null || node.publishedAt() == null
                    || node.releaseAssets() == null || node.releaseAssets().totalCount() == null
                    || node.releaseAssets().totalCount() < 0) throw invalid();
            String date;
            try { date = Instant.parse(node.publishedAt()).toString(); }
            catch (DateTimeParseException exception) { throw invalid(); }
            String title = node.name();
            if (title != null && title.codePointCount(0, title.length()) > 256) {
                title = title.substring(0, title.offsetByCodePoints(0, 256));
            }
            entries.add(new RepositoryReleaseHistory.Entry(node.tagName(), title, date, node.isPrerelease(), node.releaseAssets().totalCount()));
        }
        return new RepositoryReleaseHistory(Instant.now().toString(), releases.pageInfo().hasNextPage(), List.copyOf(entries));
    }

    private ContributionApiException invalid() {
        return new ContributionApiException(502, "GitHub returned invalid or incomplete repository release data.");
    }

    private ContributionApiException notFound() {
        return new ContributionApiException(404, "Public repository not found.");
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.repository.releases");
    }
}
