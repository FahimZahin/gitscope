package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import com.fahimzahin.gitscope.dto.GitHubRepositoryWorkResponse;
import com.fahimzahin.gitscope.dto.RepositoryWorkHistory;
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
import java.util.Set;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Service
public class GitHubRepositoryWorkService {
    private static final int LIMIT = 20;
    private static final String QUERY = """
            query RepositoryWorkHistory($owner: String!, $name: String!) {
              repository(owner: $owner, name: $name) {
                nameWithOwner isPrivate visibility
                openIssues: issues(first: 1, states: [OPEN]) { totalCount }
                closedIssues: issues(first: 1, states: [CLOSED]) { totalCount }
                openPulls: pullRequests(first: 1, states: [OPEN]) { totalCount }
                closedPulls: pullRequests(first: 1, states: [CLOSED]) { totalCount }
                mergedPulls: pullRequests(first: 1, states: [MERGED]) { totalCount }
                issues(first: 20, orderBy: {field: CREATED_AT, direction: DESC}) {
                  pageInfo { hasNextPage }
                  nodes { number title state createdAt closedAt }
                }
                pulls: pullRequests(first: 20, orderBy: {field: CREATED_AT, direction: DESC}) {
                  pageInfo { hasNextPage }
                  nodes { number title state isDraft createdAt closedAt mergedAt }
                }
              }
            }
            """;
    private final RestClient client;
    private final GitHubCredentials credentials;
    private final GitHubRateLimitGuard guard;
    private final Cache<String, RepositoryWorkHistory> cache = Caffeine.newBuilder()
            .maximumSize(100).expireAfterWrite(Duration.ofMinutes(5)).recordStats().build();

    public GitHubRepositoryWorkService(RestClient githubRestClient, GitHubCredentials credentials, GitHubRateLimitGuard guard) {
        this.client = githubRestClient;
        this.credentials = credentials;
        this.guard = guard;
    }

    public RepositoryWorkHistory getWork(String owner, String repository) {
        String login = GitHubUsername.normalize(owner);
        if (repository == null || !repository.matches("[A-Za-z0-9_.-]{1,100}")
                || repository.equals(".") || repository.equals("..")) {
            throw new ContributionApiException(400, "Invalid repository name.");
        }
        if (!credentials.authenticated()) {
            throw new ContributionApiException(503, "Repository issue and pull request analytics require GitHub sign-in or authenticated local backend startup.");
        }
        String name = repository.toLowerCase(Locale.ROOT);
        return cache.get(GitHubCredentials.cacheKey(login + "/" + name), ignored -> fetch(login, name));
    }

    private RepositoryWorkHistory fetch(String owner, String name) {
        ResponseEntity<GitHubRepositoryWorkResponse> response;
        try {
            response = client.post().uri("/graphql").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("query", QUERY, "variables", Map.of("owner", owner, "name", name)))
                    .retrieve().toEntity(GitHubRepositoryWorkResponse.class);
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
        var counts = new RepositoryWorkHistory.Counts(count(repo.openIssues()), count(repo.closedIssues()),
                count(repo.openPulls()), count(repo.closedPulls()), count(repo.mergedPulls()));
        var entries = new ArrayList<RepositoryWorkHistory.Entry>();
        var seen = new HashSet<Integer>();
        boolean issuesTruncated = append(repo.issues(), false, entries, seen);
        boolean pullsTruncated = append(repo.pulls(), true, entries, seen);
        return new RepositoryWorkHistory(Instant.now().toString(), counts, issuesTruncated, pullsTruncated, List.copyOf(entries));
    }

    private int count(GitHubRepositoryWorkResponse.Count count) {
        if (count == null || count.totalCount() == null || count.totalCount() < 0) throw invalid();
        return count.totalCount();
    }

    private boolean append(GitHubRepositoryWorkResponse.Connection connection, boolean pull,
                           List<RepositoryWorkHistory.Entry> entries, Set<Integer> seen) {
        if (connection == null || connection.pageInfo() == null || connection.pageInfo().hasNextPage() == null
                || connection.nodes() == null || connection.nodes().size() > LIMIT) throw invalid();
        for (var node : connection.nodes()) {
            if (node == null || node.number() == null || node.number() < 1 || !seen.add(node.number())
                    || node.title() == null || node.state() == null || node.createdAt() == null
                    || !(node.state().equals("OPEN") || node.state().equals("CLOSED") || (pull && node.state().equals("MERGED")))
                    || (pull && node.isDraft() == null)) throw invalid();
            String title = node.title();
            if (title.codePointCount(0, title.length()) > 256) title = title.substring(0, title.offsetByCodePoints(0, 256));
            Instant created = parse(node.createdAt());
            String endValue = switch(node.state()) {
                case "MERGED" -> node.mergedAt();
                case "CLOSED" -> node.closedAt();
                default -> null;
            };
            Instant finished = endValue == null ? null : parse(endValue);
            if (finished != null && finished.isBefore(created)) throw invalid();
            entries.add(new RepositoryWorkHistory.Entry(node.number(), pull ? "PULL" : "ISSUE", title, node.state(),
                    pull && Boolean.TRUE.equals(node.isDraft()), created.toString(), finished == null ? null : finished.toString()));
        }
        return connection.pageInfo().hasNextPage();
    }

    private Instant parse(String value) {
        try { return Instant.parse(value); }
        catch (DateTimeParseException exception) { throw invalid(); }
    }

    private ContributionApiException invalid() {
        return new ContributionApiException(502, "GitHub returned invalid or incomplete repository issue and pull request data.");
    }

    private ContributionApiException notFound() {
        return new ContributionApiException(404, "Public repository not found.");
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.repository.work");
    }
}
