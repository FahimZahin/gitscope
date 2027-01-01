package com.fahimzahin.gitscope.service;

import com.fahimzahin.gitscope.auth.GitHubCredentials;
import com.fahimzahin.gitscope.config.GitHubRateLimitGuard;
import com.fahimzahin.gitscope.dto.GitHubRepositoryCommitResponse;
import com.fahimzahin.gitscope.dto.RepositoryCommitHistory;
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
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Service
public class GitHubRepositoryCommitService {
    private static final int LIMIT = 50;
    private static final String QUERY = """
            query RepositoryCommitHistory($owner: String!, $name: String!) {
              repository(owner: $owner, name: $name) {
                nameWithOwner isPrivate visibility
                defaultBranchRef {
                  name
                  target {
                    ... on Commit {
                      history(first: 50) {
                        pageInfo { hasNextPage }
                        nodes { oid messageHeadline committedDate author { user { login } } }
                      }
                    }
                  }
                }
              }
            }
            """;
    private final RestClient client;
    private final GitHubCredentials credentials;
    private final GitHubRateLimitGuard guard;
    private final Cache<String, RepositoryCommitHistory> cache = Caffeine.newBuilder()
            .maximumSize(100).expireAfterWrite(Duration.ofMinutes(5)).recordStats().build();

    public GitHubRepositoryCommitService(RestClient githubRestClient, GitHubCredentials credentials, GitHubRateLimitGuard guard) {
        this.client = githubRestClient;
        this.credentials = credentials;
        this.guard = guard;
    }

    public RepositoryCommitHistory getHistory(String owner, String repository) {
        String login = GitHubUsername.normalize(owner);
        if (repository == null || !repository.matches("[A-Za-z0-9_.-]{1,100}")
                || repository.equals(".") || repository.equals("..")) {
            throw new ContributionApiException(400, "Invalid repository name.");
        }
        if (!credentials.authenticated()) throw new ContributionApiException(503, "Repository commit history requires GitHub sign-in or authenticated local backend startup.");
        String name = repository.toLowerCase(Locale.ROOT);
        return cache.get(GitHubCredentials.cacheKey(login + "/" + name), ignored -> fetch(login, name));
    }

    private RepositoryCommitHistory fetch(String owner, String name) {
        org.springframework.http.ResponseEntity<GitHubRepositoryCommitResponse> response;
        try {
            response = client.post().uri("/graphql").contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("query", QUERY, "variables", Map.of("owner", owner, "name", name)))
                    .retrieve().toEntity(GitHubRepositoryCommitResponse.class);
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
        // Check visibility and identity in the same GraphQL response as the commits.
        // Never return or cache private/internal repository history, even for an authorized viewer.
        if (repo == null || !Boolean.FALSE.equals(repo.isPrivate()) || !"PUBLIC".equals(repo.visibility())
                || !(owner + "/" + name).equalsIgnoreCase(repo.nameWithOwner())) throw notFound();
        String asOf = Instant.now().toString();
        var ref = repo.defaultBranchRef();
        if (ref == null) return new RepositoryCommitHistory(null, asOf, false, List.of());
        if (ref.name() == null || ref.name().isBlank() || ref.name().length() > 1024 || ref.target() == null) throw invalid();
        var history = ref.target().history();
        if (history == null || history.pageInfo() == null || history.pageInfo().hasNextPage() == null
                || history.nodes() == null || history.nodes().size() > LIMIT) throw invalid();
        var commits = new ArrayList<RepositoryCommitHistory.Entry>();
        var seen = new HashSet<String>();
        for (var node : history.nodes()) {
            if (node == null || node.oid() == null || !node.oid().matches("[0-9a-f]{40}")
                    || !seen.add(node.oid()) || node.messageHeadline() == null || node.committedDate() == null) throw invalid();
            String date;
            try { date = Instant.parse(node.committedDate()).toString(); }
            catch (DateTimeParseException exception) { throw invalid(); }
            String headline = node.messageHeadline();
            if (headline.codePointCount(0, headline.length()) > 256) headline = headline.substring(0, headline.offsetByCodePoints(0, 256));
            String author = node.author() == null || node.author().user() == null ? null : node.author().user().login();
            if (author != null && (author.isBlank() || author.length() > 100)) author = null;
            commits.add(new RepositoryCommitHistory.Entry(node.oid(), headline, date, author));
        }
        return new RepositoryCommitHistory(ref.name(), asOf, history.pageInfo().hasNextPage(), List.copyOf(commits));
    }

    private ContributionApiException invalid() {
        return new ContributionApiException(502, "GitHub returned invalid or incomplete repository commit history.");
    }

    private ContributionApiException notFound() {
        return new ContributionApiException(404, "Public repository not found.");
    }

    void bindCacheMetrics(MeterRegistry registry) {
        CaffeineCacheMetrics.monitor(registry, cache, "github.repository.commits");
    }
}
